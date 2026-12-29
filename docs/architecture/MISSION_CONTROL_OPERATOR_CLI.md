# Mission Control operator CLI

Run from a runtime checkout with an existing local exchange directory. Use the
exact customer reference, engagement reference and conversation ID.

```powershell
python -B -m cognition.mission_control_cli --store $exchangePath --customer customer-synthetic-harbor-dental --engagement eng-synthetic-harbor --conversation conv-synth-harbor --format summary
```

For a synthetic-only rehearsal, set `$exchangePath` to a fresh temporary path
and seed it with the existing test fixture:

```powershell
$exchangePath = Join-Path ([System.IO.Path]::GetTempPath()) ("fw-view-" + [guid]::NewGuid())
python -B -c "from pathlib import Path; import sys; from cognition.tests.test_mission_control_cli import seed_synthetic_store; seed_synthetic_store(Path(sys.argv[1]))" $exchangePath
```

Summary is the default. It gives provenance for the main status fields and
omits quotations. Use `--format json` for the projection's exact canonical
UTF-8 bytes. JSON can contain private quotations. Keep its output local unless
sharing is authorized. Refusals return exit status 2 with a diagnostic on
stderr and no records on stdout.

This command only opens an existing exchange. Context identifiers are
operator-supplied scope, and local filesystem access controls remain the
authentication boundary. Optional cycle, governor, delivery and capability
readers are outside the CLI's scope. Their unavailable evidence remains
UNKNOWN. The next action is advisory. No external execution is available.

On Windows, the focused projection and wrapper suites passed 10 tests with
Python 3.13 unittest and 10 with Python 3.12 pytest. Windows full cognition
discovery ran 398 tests with 322 errors versus 395 with 322 errors on the
merged baseline. The existing write path requires POSIX flock. Test-only
synthetic fixture preparation substitutes a lock in a private temporary store.
CLI reads use the real exchange without a lock substitute. Native POSIX
regression and Android were not verified.
