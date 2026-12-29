# Mission Control VIEW-1 implementation

This is a new implementation of issue #13 based on
`26d2ec2c936e32bb7f789e3ff072aaf1ec4d8e4c`. The historical Copilot source
was unavailable.

Call `cognition.mission_control.project(exchange, customer_ref=...,
engagement_ref=..., conversation_id=...)` with an existing exchange.
Optional existing governor, runner and delivery desk handles enable their
read paths. A supplied capability registry and required tags enable matching
through the origin brief. Use `canonical_json(result)` for canonical bytes.
No store or desk is constructed by the projection.

Customer locators and consent engagement references scope access. They are
operator-assigned identifiers and do not authenticate the caller. A foreign
customer or incompatible engagement returns a refusal without rows. The
caller must independently control access to the underlying store. Erased
messages retain identity and timestamp metadata, with unknown text and no
derived labels. Quotations and operator classifications are separate.
Synthetic data is labeled and incompatible synthetic scopes are refused.
Commercial stages come from the active commerce pipeline. Estimates remain
hypotheses. The projection does not expose revenue or invoke a payment policy.

Only matching, integrity-checked cycles and scoped packages are included.
Cycles spanning unrelated or erased inputs are excluded. Missing or tampered
cycles provide no evidence. Optional reads that are not configured remain
UNKNOWN. Capability reachability is NOT_PROBED. The ledger determines
as_of, and a changed ledger during the read causes refusal. This check is
not a cross-store transaction. A subsequent read can observe newer evidence.

The projection spec references a business-stage mapping in INTEGRATION_PLAN
§5. That mapping was unavailable at the base revision, so the projection
preserves the existing commerce API stage names. Operator labels and delivery
status never promote the commercial stage. Next-action output is advisory
and cannot initiate any operation.

## Verification

- Baseline on Windows with Python 3.13 at the starting commit:
  `python -m unittest discover -s cognition/tests -p 'test*.py'`.
  Ran 388 tests with 322 errors. The storage layer requires POSIX flock.
- Focused: `python -m unittest cognition.tests.test_mission_control`.
  Six tests passed. The persisted synthetic fixture scopes a lock stub to setup
  only. Reads use the existing unpatched exchange with sockets blocked.
- Focused pytest: `py -3.12 -m pytest -q -p no:cacheprovider cognition/tests/test_mission_control.py`.
  Six tests passed.
- Full suite after the change: the same unittest discovery command discovered
  394 tests with 322 errors on Windows. The unchanged error count is consistent
  with the pre-existing Windows storage blocker. A native POSIX full-suite run
  and Android remain unverified.
