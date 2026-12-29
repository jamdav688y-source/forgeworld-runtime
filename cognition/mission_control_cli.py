"""Local operator command for the existing Mission Control projection."""
import argparse
import json
from pathlib import Path
import sys

from cognition import exchange, mission_control
from evidence_envelope.envelope import LedgerIntegrityError


def _display(value):
    return "UNKNOWN" if value is None else json.dumps(value, ensure_ascii=True, sort_keys=True)


def summary(result):
    """Show operational fields with provenance. Full quotations require JSON mode."""
    fields = (
        ("Customer", result["customer"]["customer_ref"]),
        ("Engagement", result["engagement"]["engagement_ref"]),
        ("Conversation", result["source_conversation"]["conversation_id"]),
        ("Consent", result["engagement"]["consent"]),
        ("Commercial stage", result["opportunity_state"]["business_state"]),
        ("Message count", result["source_conversation"]["message_count"]),
        ("Next action (advisory)", result["next_permitted_action"]),
    )
    lines = [
        "Mission Control | " + ("SYNTHETIC" if result["synthetic"] else "NON-SYNTHETIC"),
        "As of " + _display(result["as_of"]),
    ]
    for label, entry in fields:
        sources = ", ".join(_display(source) for source in entry["sources"]) or "none"
        lines.append(f"{label}: {_display(entry['value'])} [{entry['state']}; sources: {sources}]")
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--store", required=True, type=Path, help="Existing local exchange directory")
    parser.add_argument("--customer", required=True, help="Exact customer reference")
    parser.add_argument("--engagement", required=True, help="Exact engagement reference")
    parser.add_argument("--conversation", required=True, help="Exact conversation ID")
    parser.add_argument("--format", choices=("summary", "json"), default="summary")
    args = parser.parse_args(argv)
    try:
        store = exchange.CognitiveExchange(args.store, create=False)
        result = mission_control.project(
            store, customer_ref=args.customer, engagement_ref=args.engagement,
            conversation_id=args.conversation,
        )
    except mission_control.ProjectionRefused as error:
        print(f"Mission Control refused: {error}", file=sys.stderr)
        return 2
    except (OSError, ValueError, LedgerIntegrityError):
        print("Mission Control refused: exchange ledger or evidence is unavailable or invalid.", file=sys.stderr)
        return 2
    if args.format == "json":
        sys.stdout.buffer.write(mission_control.canonical_json(result))
    else:
        sys.stdout.write(summary(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
