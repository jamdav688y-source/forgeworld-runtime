"""Read-only VIEW-1 projection over existing, operator-opened stores."""
import re

from cognition import commerce, contradiction, cxp, cycle, delivery, destination, lineage, origin


class ProjectionRefused(ValueError):
    """A refusal exposes no conversation data."""


def cell(value=None, state="UNKNOWN", sources=()):
    return {"value": value, "state": state, "sources": sorted(set(sources))}


def evidenced(value, sources, state="DERIVED"):
    return cell(value, state, sources) if sources else cell()


def canonical_json(projection):
    """Canonical UTF-8 JSON bytes, without an added newline."""
    return cxp.canonical_bytes(projection)


def _messages(records, customer, conversation, synthetic):
    rows = {}
    has_customer = False
    for rid, meta in records.items():
        if meta["kind"] != cxp.KIND_OBSERVATION or meta["representation"] != cxp.REP_QUOTATION:
            continue
        for source in meta["sources"]:
            owner, separator, mid = source["locator"].partition(f"/conversation/{conversation}/")
            if not separator or not mid or "/" in mid:
                continue
            if not owner.startswith(("customer:", "operator:")):
                continue
            if (owner.startswith("customer:") and owner != f"customer:{customer}") or (
                    (source["source_type"] == "synthetic_fixture") != synthetic):
                raise ProjectionRefused("CROSS_CUSTOMER")
            has_customer |= owner == f"customer:{customer}"
            rows[rid] = (mid, source["independence_key"].rsplit("/", 1)[-1],
                         owner.startswith("customer:"))
    if not has_customer:
        raise ProjectionRefused("CONVERSATION_NOT_BOUND")
    return rows


def _artifacts(exchange, runner, live, message_ids, registry, tags):
    cycles, lenses, contradictions, capabilities, waiting = [], {}, {}, {}, []
    if runner is None:
        return cycles, lenses, contradictions, capabilities, waiting
    for path in sorted(runner.artifact_root.glob("cxp-art-*.json")):
        try:
            artifact = runner.load(path.stem)
            inputs = {row["record_id"] for row in artifact.get("evidence_classification", ())}
        except (OSError, ValueError, TypeError, KeyError, AttributeError, cycle.CycleArtifactError):
            continue
        # A shared cycle can contain another conversation or erased evidence.
        if not inputs or not inputs <= message_ids:
            continue
        aid = path.stem
        cycles.append(aid)
        if artifact.get("termination") == cycle.AWAITING_HUMAN:
            waiting.append(aid)
        scoped_lenses = set()
        for run in artifact.get("lens_runs", ()):
            rid = run["record_id"]
            meta = live.get(rid)
            if (meta and meta["kind"] == cxp.KIND_LENS_OUTPUT
                    and set(meta["derived_from"]) == inputs):
                scoped_lenses.add(rid)
                lenses.setdefault(meta["lens_id"], []).append(rid)
        for disagreement in artifact.get("preserved_disagreements", ()):
            rid = disagreement["contradiction_id"]
            meta = live.get(rid)
            if (meta and meta["kind"] == cxp.KIND_CONTRADICTION
                    and set(meta["derived_from"]) and set(meta["derived_from"]) <= scoped_lenses
                    and contradiction.assess(exchange, rid)["status"] == "OPEN"):
                contradictions[rid] = "OPEN"
        if registry is not None and tags:
            try:
                brief = origin.origin_brief(exchange, runner, aid, capability_registry=registry,
                                            required_tags=tags)
            except origin.OriginRefused:
                continue
            capabilities[aid] = {"matches": brief["capabilities"]["matches"], "reachability": "NOT_PROBED"}
    return cycles, lenses, contradictions, capabilities, waiting


def project(exchange, *, customer_ref, engagement_ref, conversation_id, governor=None,
            runner=None, delivery_desk=None, capability_registry=None, required_tags=()):
    """Project one explicitly bound conversation. References are scopes, not authentication."""
    if not all(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_.:-]+", value)
               for value in (customer_ref, engagement_ref, conversation_id)):
        raise ProjectionRefused("INVALID_CONTEXT")
    synthetic = customer_ref.startswith("customer-synthetic-")
    if synthetic != engagement_ref.startswith("eng-synthetic-"):
        raise ProjectionRefused("CROSS_CUSTOMER")
    ledger = exchange.ledger_entries()
    governance = governor.ledger_entries() if governor is not None else ()
    records = {meta["record_id"]: meta for meta in exchange.all_record_metadata()}
    live = {rid: meta for rid, meta in records.items() if not meta["erased"]}
    bindings = _messages(records, customer_ref, conversation_id, synthetic)
    specs = {rid: meta["outcome_spec"] for rid, meta in live.items()
             if meta.get("outcome_spec", {}).get("engagement_ref") == engagement_ref}
    if any(spec["customer_ref"] != customer_ref or spec["synthetic"] != synthetic for spec in specs.values()):
        raise ProjectionRefused("CROSS_CUSTOMER")
    consents = {records[rid]["consent_ref"] for rid in bindings if records[rid].get("consent_ref")}
    if any(rid not in records or records[rid].get("commerce", {}).get("engagement_ref") != engagement_ref
           for rid in consents):
        raise ProjectionRefused("ENGAGEMENT_NOT_BOUND")
    if not consents and not specs and any(meta.get("commerce", {}).get("engagement_ref") == engagement_ref
                                         for meta in live.values()):
        raise ProjectionRefused("ENGAGEMENT_NOT_BOUND")
    # Operator-authored messages have no customer locator. Require their own engagement binding.
    if any(not is_customer and records[rid].get("consent_ref") not in consents
           for rid, (_, _, is_customer) in bindings.items()):
        raise ProjectionRefused("ENGAGEMENT_NOT_BOUND")
    problems = sorted({problem for rid in consents for problem in
                       destination.consent_problems(rid, engagement_ref, records.get, records)})
    consent = ("NONE" if not consents else "WITHDRAWN_OR_VOIDED" if problems else "ACTIVE")
    occurrences = {}
    for entry in ledger:
        if entry.get("entry") == "OCCURRENCE" and entry.get("record_id") in bindings:
            occurrences.setdefault(entry["record_id"], []).append(entry["observed_at"])
    message_ids = set(bindings) & live.keys()
    messages, source_refs, files = [], {}, {}
    for rid, (mid, author, is_customer) in sorted(bindings.items(),
                                                   key=lambda item: (min(occurrences.get(item[0], [""])), item[0])):
        for source in records[rid]["sources"]:
            locator = source["locator"]
            if locator.startswith("import-file:sha256:"):
                files.setdefault(locator, []).append(rid)
        labels = {}
        quotation = cell()
        if rid in message_ids:
            payload = exchange.get_record(rid).payload()
            match = re.search(r" source:(\S+) imported_at:", payload["subject"])
            if match:
                source_refs.setdefault(match[1], []).append(rid)
            quotation = cell(payload["statement"], "OBSERVED", [rid])
            for claim_id, meta in live.items():
                if meta["kind"] == cxp.KIND_CLAIM and list(meta["derived_from"]) == [rid]:
                    body = exchange.get_record(claim_id).payload()
                    if body["subject"].startswith("classified-by:") and body["statement"].startswith("OPERATOR CLASSIFICATION: "):
                        labels[claim_id] = body["statement"].removeprefix("OPERATOR CLASSIFICATION: ")
        else:
            quotation["erased"] = True
        messages.append({"message_id": mid, "record_id": rid,
                         "author": cell(("customer-author:" if is_customer else "operator:") + author, "OBSERVED", [rid]),
                         "sent_at": evidenced(min(occurrences[rid]), [rid], "OBSERVED") if rid in occurrences else cell(),
                         "text": quotation, "classifications": evidenced(labels, labels)})
    dates = [(date, rid) for rid, times in occurrences.items() for date in times]
    customers = sorted(rid for rid in bindings if bindings[rid][2])
    operators = sorted(set(bindings) - set(customers))
    visible_customers = sorted(set(customers) & message_ids)
    verification = {rid: meta["verification_outcome"] for rid, meta in live.items()
                    if meta["kind"] == cxp.KIND_VERIFICATION_RESULT
                    and set(meta["derived_from"]) <= message_ids
                    and meta.get("verification_target") in {live[mid]["content_id"] for mid in message_ids}}
    commercial = commerce.engagement_state(exchange, engagement_ref) if any(
        meta.get("commerce", {}).get("engagement_ref") == engagement_ref for meta in live.values()) else None
    stage = commercial["status"] if commercial else None
    estimates = commercial["hypotheses"]["estimates"] if commercial else []
    cycles, lenses, contradictions, matches, waiting = _artifacts(
        exchange, runner, live, message_ids, capability_registry, required_tags)
    packages = {}
    signed = []
    if delivery_desk is not None:
        for rid, meta in live.items():
            package = meta.get("delivery_package")
            parents = set(meta["derived_from"])
            if (package and package["customer_ref"] == customer_ref and package["synthetic"] == synthetic
                    and parents and parents <= (message_ids | specs.keys()) and parents & message_ids):
                try:
                    status = delivery_desk.status(package["package_id"])
                except (OSError, ValueError, TypeError, KeyError, AttributeError, delivery.DeliveryRefused):
                    status = {"package_id": package["package_id"], "status": delivery.INVALID,
                              "intact": False, "current": None}
                packages[rid] = {key: status[key] for key in ("package_id", "status", "intact", "current")}
                if status["current"] and status["status"] == delivery.APPROVED_FOR_HANDOFF and status["signer_id"]:
                    signed.append(rid)
    open_gates = {}
    if consent != "ACTIVE":
        open_gates["CONSENT_REQUIRED"] = sorted(consents or set(bindings))
    if waiting:
        open_gates["CYCLE_APPROVAL"] = waiting
    for rid, package in packages.items():
        if package["current"] and package["intact"] and package["status"] in (
                delivery.VALIDATED, delivery.APPROVED_FOR_HANDOFF, delivery.DELIVERED):
            if rid not in signed:
                open_gates.setdefault(package["status"], []).append(rid)
    unclassified = [row["record_id"] for row in messages if row["record_id"] in visible_customers
                    and row["classifications"]["state"] == "UNKNOWN"]
    choices = [
        (open_gates.get("CONSENT_REQUIRED"), "RECORD_CONSENT"),
        (unclassified, "CLASSIFY"),
        (visible_customers if not cycles else (), "START_CYCLE"),
        (waiting, "REVIEW_CYCLE"),
        (cycles if not specs else (), "PROPOSE_OUTCOME_SPEC"),
        (open_gates.get(delivery.VALIDATED), "REVIEW_PACKAGE"),
        (open_gates.get(delivery.APPROVED_FOR_HANDOFF), "SIGN_HANDOFF"),
        (signed, "MANUAL_HANDOFF_THEN_RECORD_DELIVERY"),
    ]
    action = next((cell(name, "DERIVED", ids) for ids, name in choices if ids),
                  cell("NONE", "DERIVED", bindings))
    timestamps = [entry[key] for entry in (*ledger, *governance) for key in ("timestamp", "observed_at")
                  if isinstance(entry.get(key), str)]
    result = {
        "projection": "conversation-opportunity/v1", "as_of": max(timestamps, default=None), "synthetic": synthetic,
        "customer": {"customer_ref": cell(customer_ref, "OBSERVED", customers),
                     "account_ref": evidenced(commercial["account_ref"] if commercial else None,
                                              sorted(consents & live.keys()), "OBSERVED")},
        "engagement": {"engagement_ref": evidenced(engagement_ref, consents | specs.keys()),
                       "consent": cell({"status": consent, "problems": problems}, "DERIVED", consents or bindings),
                       "bound_spec_ids": evidenced(sorted(spec["spec_id"] for spec in specs.values()), specs)},
        "source_conversation": {
            "conversation_id": cell(conversation_id, "OBSERVED", bindings),
            "import_files": evidenced(sorted(files), {rid for ids in files.values() for rid in ids}, "OBSERVED"),
            "source_refs": evidenced(sorted(source_refs), {rid for ids in source_refs.values() for rid in ids}, "OBSERVED"),
            "first_message_at": cell(min(dates)[0], "OBSERVED", [min(dates)[1]]) if dates else cell(),
            "last_message_at": cell(max(dates)[0], "OBSERVED", [max(dates)[1]]) if dates else cell(),
            "message_count": cell(len(messages), "OBSERVED", bindings)},
        "messages": messages,
        "evidence_status": {
            "customer_message_count": cell(len(customers), "DERIVED", bindings),
            "operator_message_count": cell(len(operators), "DERIVED", bindings),
            "independent_origins": evidenced(lineage.shared_origins(records.get, visible_customers)["independent_origin_count"],
                                             visible_customers),
            "verification": evidenced(verification, verification, "OBSERVED") if verification
                            else cell("UNVERIFIED", "UNVERIFIED", bindings)},
        "lens_analysis": {"cycles": evidenced(cycles, cycles), "lens_outputs": evidenced(lenses, [r for v in lenses.values() for r in v]),
                          "limitations": cell("Lens questions are media-shaped.", "DERIVED", cycles) if cycles else cell()},
        "open_contradictions": evidenced(contradictions, contradictions),
        "opportunity_state": {
            "business_state": evidenced(stage, commercial["milestones"].get(stage, ()) if stage else ()),
            "hypotheses": evidenced(estimates, commercial["milestones"].get(commerce.ESTIMATE_RECORDED, ())
                                    if commercial else (), "HYPOTHESIS")},
        "matched_artifacts": {"capability_matches": evidenced(matches, matches, "NOT_PROBED"),
                              "packages": evidenced(packages, packages)},
        "required_human_approvals": cell(open_gates, "DERIVED", bindings),
        "next_permitted_action": action,
    }
    if exchange.ledger_entries() != ledger or (governor is not None and governor.ledger_entries() != governance):
        raise ProjectionRefused("STORE_CHANGED")
    return result
