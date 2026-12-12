# Proposal

## Why

`dataParser` has 13 pytest files / 70 tests, but CI never runs them: `.github/workflows/test.yml` executes only the renderer suite. The pipeline most likely to break silently when the game or the trade API changes shape is the least observed. In addition, `dataParser/tests/test_main.py::test_main_does_not_throw` calls `main()` for real — it writes into `output/` and requires local vendor data that a fresh clone (and CI) does not have, so even a local pytest run fails on any machine without a PoE2 install. And `dataParser/pyproject.toml` carries no dependency manifest, so the environment (pandas, cloudscraper, tqdm) is unpinned and not reproducible.

## What Changes

- **Dependency manifest**: `dataParser` declares its runtime dependencies (requirements.txt or `pyproject.toml` `[project]` dependencies) so the test environment is reproducible.
- **Hermetic tests**: `test_main.py` skips the real-run smoke test when vendor data is absent (`pytest.mark.skipif` on the vendor directories), keeping it meaningful on maintainer machines while CI-safe.
- **CI pytest job**: `.github/workflows/test.yml` gains a job that installs the manifest and runs `pytest` for `dataParser` on every push/PR (same triggers as the existing test job).

Out of scope: adding contract tests for the trade2 API shape, scheduling data refreshes, testing `main/` (Electron) — tracked separately in the fork's follow-ups.

## Capabilities

### New Capabilities

(none — pure tooling/CI change, no app or pipeline behavior changes; `skip_specs: true`)

## Impact

- Files: `dataParser/pyproject.toml` (or new `requirements.txt`), `dataParser/tests/test_main.py`, `.github/workflows/test.yml`.
- **Upstream mergeability**: `test.yml` is shared with upstream — the added job is a separate, self-contained block; `pyproject.toml` and `test_main.py` are upstream files edited additively. Conflict risk low.
- **Gamepad feature**: unaffected.
- **Linux (X11/Wayland)**: unaffected; the CI job runs on ubuntu-latest like the rest of CI.
