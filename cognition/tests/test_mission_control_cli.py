"""Synthetic tests for the local, read-only operator entry point."""
from contextlib import nullcontext, redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from cognition import commerce, conversation_import, mission_control_cli
from cognition.exchange import CognitiveExchange
from cognition.tests._commerce_events import signal
from cognition.tests.test_conversation_import import (
    HARBOR, HARBOR_ACCT, HARBOR_ENG, OPERATOR, TEXT, TEXT_MAP,
)
from cognition.tests.test_exchange import snapshot


def seed_synthetic_store(root):
    """Build an isolated test store. The lock stub is used only for fixture writes."""
    store = CognitiveExchange(root)
    importer = conversation_import.ConversationImporter(store, Mock(_active_cycles=[]))
    with patch.object(CognitiveExchange, "_lock", return_value=nullcontext()):
        consent = store.ingest(signal(
            commerce.INTEREST_CONFIRMED, engagement=HARBOR_ENG, account=HARBOR_ACCT,
            entry="synthetic-cli-consent", summary="Agreed to talk", consent_ref="consent-example"))
        records = importer.import_text(
            TEXT, customer_ref=HARBOR, engagement_ref=HARBOR_ENG, consent_record_id=consent.record_id,
            participants=TEXT_MAP, source_ref="operator-record:synthetic-cli", synthetic=True,
            operator_id=OPERATOR, imported_at="2026-10-19T00:00:00Z")
    return store, records


class MissionControlCliTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name) / "exchange"
        self.store, self.records = seed_synthetic_store(self.root)

    def run_cli(self, *, fmt="summary", customer=HARBOR, store=None):
        stdout = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
        stderr = io.StringIO()
        def deny(*args, **kwargs):
            raise AssertionError("Unexpected write, network use, or execution")
        with (redirect_stdout(stdout), redirect_stderr(stderr),
              patch("socket.socket", side_effect=deny),
              patch("pathlib.Path.mkdir", side_effect=deny),
              patch.object(CognitiveExchange, "ingest", side_effect=deny),
              patch.object(CognitiveExchange, "_lock", side_effect=deny),
              patch("cognition.cycle.CycleRunner.run", side_effect=deny)):
            code = mission_control_cli.main([
                "--store", str(store or self.root), "--customer", customer,
                "--engagement", HARBOR_ENG, "--conversation", "conv-synth-harbor", "--format", fmt,
            ])
        stdout.flush()
        return code, stdout.buffer.getvalue(), stderr.getvalue()

    def test_summary_and_canonical_json_are_read_only(self):
        before = snapshot(self.root)
        code, summary, errors = self.run_cli()
        self.assertEqual((code, errors), (0, ""))
        self.assertIn(b"SYNTHETIC", summary)
        self.assertIn(b"Commercial stage:", summary)
        self.assertIn(b"sources:", summary)
        self.assertIn(b"advisory", summary)
        self.assertNotIn("café".encode(), summary)
        code, raw, errors = self.run_cli(fmt="json")
        self.assertEqual((code, errors), (0, ""))
        result = json.loads(raw)
        self.assertTrue(result["synthetic"])
        self.assertEqual(raw, mission_control_cli.mission_control.canonical_json(result))
        self.assertEqual(raw, self.run_cli(fmt="json")[1])
        self.assertEqual(before, snapshot(self.root))

    def test_wrong_customer_and_missing_store_refuse_without_output(self):
        code, output, errors = self.run_cli(fmt="json", customer="customer-synthetic-other")
        self.assertEqual((code, output), (2, b""))
        self.assertIn("CROSS_CUSTOMER", errors)
        missing = self.root / "missing"
        self.assertEqual(self.run_cli(store=missing)[:2], (2, b""))
        self.assertFalse(missing.exists())

    def test_erased_quote_remains_unknown_with_no_text(self):
        message_id = self.records["messages"][0]["record_id"]
        with patch.object(CognitiveExchange, "_lock", return_value=nullcontext()):
            self.store.erase(message_id, "synthetic-cli-fixture")
        before = snapshot(self.root)
        code, output, _ = self.run_cli(fmt="json")
        self.assertEqual(code, 0)
        row = next(row for row in json.loads(output)["messages"] if row["record_id"] == message_id)
        self.assertEqual(row["text"], {"value": None, "state": "UNKNOWN", "sources": [], "erased": True})
        self.assertEqual(before, snapshot(self.root))
