"""VIEW-1 tests using synthetic, local-only records."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from cognition import cxp, cycle, mission_control as view

CUSTOMER = "customer-synthetic-example"
ENGAGEMENT = "eng-synthetic-example"
CONVERSATION = "conv-example"


class ProjectionTests(unittest.TestCase):
    def setUp(self):
        self.metadata = {
            "record_id": "message", "kind": cxp.KIND_OBSERVATION,
            "representation": cxp.REP_QUOTATION, "erased": False,
            "content_id": "message-content", "consent_ref": None,
            "sources": [
                {"locator": f"customer:{CUSTOMER}/conversation/{CONVERSATION}/one",
                 "source_type": "synthetic_fixture", "independence_key": "example/author/sam"},
                {"locator": "import-file:sha256:example", "source_type": "synthetic_fixture",
                 "independence_key": "example/author/sam"},
            ],
            "derived_from": [], "privacy": cxp.PRIV_INTERNAL,
            "provenance": cxp.OBSERVED, "evidence": cxp.EV_SINGLE_SOURCE, "verification": cxp.VER_UNVERIFIED,
        }
        for index, source in enumerate(self.metadata["sources"]):
            source["source_id"] = f"source-{index}"
        self.metadata["root_sources"] = self.metadata["sources"]
        self.entry = {"entry": "OCCURRENCE", "record_id": "message", "observed_at": "2026-01-01T00:00:00Z"}
        self.claim = {"record_id": "label", "kind": cxp.KIND_CLAIM,
                      "erased": False, "derived_from": ["message"]}
        self.quote = {"statement": "Looks paid. Synthetic fixture only.",
                      "subject": "conversation:conv-example source:fixture imported_at:2026-01-02T00:00:00Z"}

    def store(self):
        exchange = Mock(spec=["all_record_metadata", "ledger_entries", "get_record"])
        exchange.all_record_metadata.return_value = (self.metadata, self.claim)
        exchange.ledger_entries.return_value = (self.entry,)
        payloads = {"message": self.quote, "label": {"statement": "OPERATOR CLASSIFICATION: INTEREST",
                                                    "subject": "classified-by:operator-test"}}
        exchange.get_record.side_effect = lambda rid: Mock(payload=lambda: payloads[rid])
        return exchange

    def read(self, exchange=None, **kwargs):
        context = {"customer_ref": CUSTOMER, "engagement_ref": ENGAGEMENT, "conversation_id": CONVERSATION}
        return view.project(exchange or self.store(), **(context | kwargs))

    def test_restart_read_only_unknown_and_no_socket(self):
        before = json.dumps([self.metadata, self.claim, self.entry, self.quote], sort_keys=True)
        with patch("socket.socket", side_effect=AssertionError("outbound access")) as socket:
            first = self.read()
            self.assertEqual(view.canonical_json(first), view.canonical_json(self.read()))
            socket.assert_not_called()
        self.assertEqual(before, json.dumps([self.metadata, self.claim, self.entry, self.quote], sort_keys=True))
        self.assertEqual(first["opportunity_state"]["business_state"], view.cell())
        self.assertEqual(first["messages"][0]["text"]["value"], self.quote["statement"])
        self.assertEqual(first["messages"][0]["classifications"]["value"], {"label": "INTEREST"})
        self.assertEqual(first["as_of"], self.entry["observed_at"])
        self.assertTrue(first["synthetic"])

    def test_foreign_customer_gets_no_payload(self):
        exchange = self.store()
        with self.assertRaisesRegex(view.ProjectionRefused, "^CROSS_CUSTOMER$"):
            self.read(exchange, customer_ref="customer-synthetic-foreign")
        exchange.get_record.assert_not_called()

    def test_erasure_hides_quote_and_derived_label(self):
        self.metadata["erased"] = True
        exchange = self.store()
        projection = self.read(exchange)
        self.assertEqual(projection["messages"][0]["text"], view.cell() | {"erased": True})
        self.assertEqual(projection["messages"][0]["classifications"], view.cell())
        exchange.get_record.assert_not_called()

    def test_consent_withdrawal_uses_live_commercial_metadata(self):
        self.metadata["consent_ref"] = "consent"
        details = {"engagement_ref": ENGAGEMENT, "account_ref": "acct-synthetic-example",
                   "stage": "INTEREST_CONFIRMED", "target_record": None}
        consent = {"record_id": "consent", "kind": cxp.KIND_COMMERCIAL_SIGNAL,
                   "erased": False, "commerce": details, "consent_ref": "external-consent"}
        reversal = {"record_id": "withdrawal", "kind": cxp.KIND_COMMERCIAL_SIGNAL, "erased": False,
                    "commerce": details | {"stage": "REVERSAL", "target_record": "consent"}}
        exchange = self.store()
        exchange.all_record_metadata.return_value += (consent, reversal)
        projection = self.read(exchange)
        self.assertEqual(projection["engagement"]["consent"]["value"]["status"], "WITHDRAWN_OR_VOIDED")
        self.assertEqual(projection["next_permitted_action"]["value"], "RECORD_CONSENT")
        self.assertEqual(projection["opportunity_state"]["business_state"], view.cell())

    def test_cycle_cannot_reference_a_lens_from_another_conversation(self):
        exchange = self.store()
        exchange.all_record_metadata.return_value += ({
            "record_id": "foreign-lens", "kind": cxp.KIND_LENS_OUTPUT,
            "erased": False, "derived_from": ["foreign-message"], "lens_id": "foreign",
        },)
        with TemporaryDirectory() as root:
            runner = Mock(artifact_root=Path(root))
            runner.load.return_value = {
                "evidence_classification": [{"record_id": "message"}],
                "lens_runs": [{"record_id": "foreign-lens", "lens_id": "foreign"}],
            }
            (Path(root) / "cxp-art-test.json").write_text("{}", encoding="utf-8")
            result = self.read(exchange, runner=runner)
        self.assertEqual(result["lens_analysis"]["lens_outputs"], view.cell())
        self.assertNotIn(b"foreign-lens", view.canonical_json(result))

    def test_missing_and_tampered_artifacts_are_excluded(self):
        with TemporaryDirectory() as root:
            runner = Mock(artifact_root=Path(root))
            runner.load.side_effect = cycle.CycleArtifactError("tampered")
            self.assertEqual(self.read(runner=runner)["lens_analysis"]["cycles"], view.cell())
            (Path(root) / "cxp-art-tampered.json").write_text("{}", encoding="utf-8")
            self.assertEqual(self.read(runner=runner)["lens_analysis"]["cycles"], view.cell())
            runner.load.assert_called_once_with("cxp-art-tampered")




class PersistedProjectionTests(unittest.TestCase):
    def test_real_exchange_reopen_with_unchanged_files(self):
        from contextlib import nullcontext

        from cognition import commerce, conversation_import
        from cognition.exchange import CognitiveExchange
        from cognition.tests._commerce_events import signal
        from cognition.tests.test_conversation_import import (
            HARBOR, HARBOR_ACCT, HARBOR_ENG, OPERATOR, TEXT, TEXT_MAP,
        )
        from cognition.tests.test_exchange import snapshot

        with TemporaryDirectory() as folder:
            root = Path(folder)
            exchange = CognitiveExchange(root)
            importer = conversation_import.ConversationImporter(exchange, Mock(_active_cycles=[]))
            context = dict(customer_ref=HARBOR, engagement_ref=HARBOR_ENG,
                           conversation_id="conv-synth-harbor")
            # The Windows-only fixture seeding bypass is scoped to one private process.
            with patch.object(CognitiveExchange, "_lock", return_value=nullcontext()):
                consent = exchange.ingest(signal(
                    commerce.INTEREST_CONFIRMED, engagement=HARBOR_ENG, account=HARBOR_ACCT,
                    entry="synthetic-consent", summary="Agreed to talk", consent_ref="consent-example"))
                importer.import_text(
                    TEXT, customer_ref=HARBOR, engagement_ref=HARBOR_ENG,
                    consent_record_id=consent.record_id, participants=TEXT_MAP,
                    source_ref="operator-record:synthetic-example", synthetic=True, operator_id=OPERATOR,
                    imported_at="2026-10-19T00:00:00Z")
            before = snapshot(root)
            with patch("socket.socket", side_effect=AssertionError("outbound access")):
                first = view.project(exchange, **context)
                reopened = CognitiveExchange(root)
                self.assertEqual(view.canonical_json(first), view.canonical_json(view.project(reopened, **context)))
            self.assertEqual(snapshot(root), before)
            self.assertEqual(first["source_conversation"]["message_count"]["value"], 3)
