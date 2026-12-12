# Design

## Context

`dataParser` has 13 pytest files / 70 tests; `.github/workflows/test.yml` runs only the renderer suite. `dataParser/pyproject.toml` contains only `[tool.pytest.ini_options]` (`pythonpath = [".", "src"]`) — no dependency manifest. `tests/test_main.py::test_main_does_not_throw` calls `main()` for real: it requires `dataParser/data/vendor/` inputs (Windows Steam export, `.gitkeep`-only in git) and writes into `output/`, so it fails on any fresh clone/CI. The other `test_main` case (`test_main_pulls`) mocks both providers and is environment-safe.

## Goals / Non-Goals

**Goals:**
- The pytest suite runs on every push/PR alongside the renderer suite.
- The suite passes on a machine without vendor data (skip, not fail, where data is required).
- Dependency versions pinned and reproducible.

**Non-Goals:**
- Contract tests for the trade2 API shape, scheduled data refreshes, Electron main-process tests, replacing the vendor-data workflow.

## Decisions

1. **`requirements.txt` over a `[project]` table.** The package has no build/packaging setup and runs as scripts from `src/`; a pinned `requirements.txt` (pandas, cloudscraper, tqdm — exact versions read from the maintainer environment during apply) is the minimal reproducible contract. Adding a `[project]` table would imply a build backend nobody uses. pytest is installed by CI explicitly (`pip install -r requirements.txt pytest`) and stays out of the runtime manifest.
2. **Skip, don't mock, the vendor-dependent smoke test.** `test_main_does_not_throw` gets `@pytest.mark.skipif` on the absence of vendor inputs (vendor config/directories empty), with a reason string pointing at the dataParser README. Mocking a full `main()` run would test the mocks; skipping keeps the test meaningful for maintainers with a real install. `test_main_pulls` stays unskipped (already hermetic) unless the task run proves otherwise.
3. **Separate CI job, blocking, same triggers.** `test.yml` gains a `data-parser-tests` job: checkout, `actions/setup-python@v6`, install manifest + pytest, run `pytest` with `working-directory: ./dataParser`. Blocking like the renderer job — if the run exposes pre-existing failures, they are fixed (or given targeted skips with reasons) as part of this change's tasks rather than hidden behind `continue-on-error`.

## Risks / Trade-offs

- [The suite may expose latent failures never seen in CI] → That is the point of the change; tasks include a local full-suite run first, fixing or explicitly justifying skips.
- [Pinned versions drift from the maintainer's real environment] → Versions are read from the maintainer environment at apply time; a later upgrade is a normal PR.
- [`test.yml` is upstream-shared] → The job is an added self-contained block; upstream merge conflict risk is a one-line context adjustment.

## Migration Plan

No app or data behavior changes; CI-only plus test-skip guards. Rollback is a plain revert.

## Open Questions

None material.
