# Benchmarks

Measured locally on 2026-12-21 (Python 3.12, single machine, synthetic/local workloads). These are reproducibility checks, not production capacity claims; rerun the command on your hardware before quoting a number.

No standalone benchmark script yet. Measured on 2026-12-21 with Node v24.22.1 after `npm ci` in `backend/`: `7 pass, 0 fail` in `450 ms` (`npm test`, node:test integration suite covering health, CRUD, mass-assignment rejection, validation, search/stats and the 429 rate limiter). That is a correctness timing, not a load test.
