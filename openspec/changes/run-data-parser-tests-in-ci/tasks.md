# Tasks

## 1. Reproducible environment

- [ ] 1.1 Create `dataParser/requirements.txt` with pinned runtime versions (pandas, cloudscraper, tqdm — read from the maintainer environment). Verify: `python -m venv /tmp/dp-venv && /tmp/dp-venv/bin/pip install -r dataParser/requirements.txt pytest` succeeds

## 2. Hermetic tests

- [ ] 2.1 Add the `skipif` guard to `tests/test_main.py::test_main_does_not_throw` on absent vendor inputs with a reason pointing at the dataParser README. Verify: `pytest` in `dataParser/` on this machine (no vendor data) skips the smoke test, passes everything else; on a machine with vendor data the smoke test still runs

## 3. CI job

- [ ] 3.1 Add the `data-parser-tests` job to `.github/workflows/test.yml`: checkout, `actions/setup-python@v6`, install requirements + pytest, run `pytest` with `working-directory: ./dataParser`; fix or explicitly skip-with-reason any pre-existing suite failures the first CI run exposes. Verify: YAML parses and the job structure mirrors the existing test job; the job is green on the next push

## Workflow follow-up

- Archive via `/opsx:archive run-data-parser-tests-in-ci` (no spec sync — `skip_specs: true`)
