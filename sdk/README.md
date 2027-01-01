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
