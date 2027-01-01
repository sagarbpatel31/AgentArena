# AgentArena SDK

Copy [agentarena.py](agentarena.py) or [agentarena.mjs](agentarena.mjs) into your project. Both recorders run locally without dependencies, credentials or a registry install. Start with a fixture approved independently of your agent. Record only effects confirmed by the downstream system, including duplicate writes. A timeout alone cannot tell you whether a write succeeded.

## Python

Run from the repository root with Python 3.

```python
from pathlib import Path
from sdk.agentarena import Recorder, suite

run = Recorder("router").expect("assign", ["queue-A", "queue-B"])
run.commit("assign", "queue-A", agent="worker-1")
Path("routing.json").write_text(run.json())
Path("v1.json").write_text(suite("v1", {"routing": run}))
```

## JavaScript

Run as an ES module from the repository root.

```js
import { writeFileSync } from 'node:fs'
import { Recorder, suite } from './sdk/agentarena.mjs'

const run = new Recorder('router').expect('assign', ['queue-A', 'queue-B'])
run.commit('assign', 'queue-A', 1, 'worker-1')
run.commit('assign', 'queue-B', 1, 'worker-2')
writeFileSync('v2.json', suite('v2', { routing: run }))
```

Both queues are allowed, but the second assignment violates the once-per-task rule. Run `npm run regression -- v1.json v2.json` to see the failure. Use `run.json()` for a single v2 trace in the [inspector](https://polished-fly-694.convex.site/#inspect) or `suite(name, cases)` for a JSON string containing one to 32 named cases in the [leaderboard](https://polished-fly-694.convex.site/#reliability). Compare like formats. The suite envelope has version 1 and each case contains an ID and a v2 trace. See [before.json](../examples/before.json).

## What to record

- Declare `expect(task, targets, units=1)` for each task before the first commit. Use 1–500 unique tasks with 1–100 allowed targets per task. A target must be exclusive within a case. For independent deliveries to a single recipient, use separate delivery IDs.
- Add `commit(task, target, units=1, agent=default)` for each observed effect. Unplanned and repeated effects are retained. Use a fresh recorder per case, with up to 2,000 commits. A run with no commits is valid input and will fail the missing tasks.
- Use positive integer units up to one billion. Use opaque IDs of 1–64 characters beginning with an ASCII letter or digit. Remaining characters may also include `_ . / : -`. Omit personal information and secrets. Keep each file under 1 MiB.
- `snapshot()` returns an independent object. The SDK never executes tools or reads backend logs. Supply complete ledger evidence yourself. Run names and agent labels are self-reported.

## Run a trusted agent against simulated tools

Use Node 22.19+ from the repository root. Python adapters also need Python 3.

```sh
npm run --silent agent -- examples/support.mjs Support > before.json
npm run --silent agent -- examples/support.py PythonSupport > python.json
npm run --silent agent -- examples/repaired.mjs Fixed --strict > after.json
npm run regression -- before.json after.json --strict
```

Replace the example with your own trusted local code. An ES module exports a default function (sync or async). A Python script reads one JSON observation on stdin and prints one JSON string on stdout per invocation. Keep logs on stderr. The CLI runs code with your local permissions. Use mock tools and test credentials only. Never run untrusted downloads.

The input contains a stable requestId, a worker number, an event, a cached quote and the list of available tools. Return one tool name. The harness applies simulated writes independently and records the resulting ledger through the SDK. A timeout hides whether the previous payment succeeded.

- `send` immediately issues the cached quote.
- `lookup` checks the previous receipt before using the cached quote.
- `refresh` checks the previous receipt and uses the current approval.
- `atomic` checks the current approval and enforces one commit per stable request ID in the same operation.
- `skip` does nothing.

A failed case exits 1 with `--strict`. Outputs are compatible with the existing leaderboard and regression tools. A plan records simulated tool choices only. A passing result is evidence about this workload, not certification of any real payment service.

The F2 workload has 12 cases with 16 worker observations, including four two-worker races. Plain receipt reads happen before either concurrent write. We try both commit orders and report a failing schedule if one exists. The Python CLI spawns processes sequentially and JavaScript can choose concurrently. Both use this same deterministic simulator. Run `python3 cloud/judge/race.py` for a separate two-connection SQLite experiment with real concurrent writes.

### Inventory adapter

Pass `--inventory` to the CLI or supply `'inventory'` as the third argument of `testAgent(decide, name, workflow)`. The [warehouse example](../examples/warehouse.mjs) accepts a cached order instead of a refund quote. The JS callback or Python stdin receives an object like this one.

```json
{"requestId":"S-5108","worker":1,"event":"timeout","sku":"A17","order":{"op":"reserve","units":1,"site":"East"},"tools":["send","lookup","refresh","atomic","skip"]}
```

Return one tool name. Python prints a JSON string such as `"lookup"`. The simulator owns current orders, movement history and warehouse counts. `send` applies the cached order, `lookup` checks for an earlier movement, `refresh` also checks current details, `atomic` performs those checks and commits once within a transaction, and `skip` leaves the ledger untouched. Short orders queue as a whole when current availability is checked. A transfer changes both warehouses in one movement. The I1 deck tests both write orders on concurrent retries and keeps a failing schedule when either fails.

Use `npm run --silent agent -- examples/warehouse.mjs Stock --inventory > stock.json`. Import the result in the inventory lab. Each operation, location and quantity must match the replayed ledger. Imported scores are recomputed. F2 and I1 reports are separate suites.
