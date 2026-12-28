# AgentArena

AgentArena checks whether a tool-using agent changed the right thing exactly once. Run controlled failures in two simulated workflows, or audit committed actions from a separate application. The default dashboard runs offline.

## Try the 90-second demo

1. Download the **AgentArena-v0.3** artifact from a successful [GitHub Actions run](https://github.com/sagarbpatel31/AgentArena/actions), extract it and open `AgentArena.html`. Alternatively, build from source below.
2. Select **Refunds** and **Run simulation**. Atlas retries a committed 50-credit refund after losing the acknowledgment. Nova issues 80 credits using an outdated approval for 40. Echo issues the correct 20. The three approvals total 110, while the actual writes total 200.
3. Select **Explain failures** to see that removing the timeout saves 50 credits and removing the stale approval saves 40. Select **Run recovery**. Reusing the request identity and checking the latest approval prevents both errors. Inspect the event log, scrub the timeline and export the trace.
4. Switching scenarios restores the default faults with recovery off. Select **Airline** to see the same fault schedule cause a seat collision. Open **Audit trace → Load example** to inspect a separate notification workflow with four tasks and two workers.

| Default faults | Baseline | Recovery |
| --- | --- | --- |
| Refunds | 1/3 correct, 90 excess credits | 3/3 correct, 0 excess |
| Airline | 1/3 unique, 2 duplicate tickets | 3/3 unique, 0 duplicates |

Enable **Agent crash** to stop Echo before its write. Recovery resumes the pending task. Fault switches lock when changing them would alter the visible history. Local history retains the last 30 completed configurations. Export JSON to preserve the exact events before upgrading.

## Test your own workflow

Use **Audit trace** to open or paste a v2 JSON file, or use the CLI with Node 22.19. No package installation is needed for the CLI.

```sh
node scripts/audit.mjs examples/notifications.json
```

The example intentionally fails. Exit status 0 means all expectations passed, 1 means an audit failed and 2 means invalid input. The command prints a JSON report to standard output for valid files.

```json
{
  "version": 2,
  "tasks": [{"id":"job-7","targets":["worker-A","worker-B"],"units":1}],
  "effects": [{"task":"job-7","agent":"scheduler","target":"worker-A","units":1}]
}
```

Define tasks from the expected business outcome before the run. Collect effects independently from the application's committed ledger, including any duplicate writes. A timeout or an agent saying “done” is insufficient evidence. Use anonymous IDs and omit prompts, credentials and personal data. The browser processes imported traces in memory and does not send them to the cloud verifier.

- Every task expects one committed action on one permitted target, with exactly the specified quantity. A target can be used only once across the trace. Use distinct target IDs for independent operations.
- Missing, repeated, unexpected, misdirected and incorrectly sized writes fail the audit. Reusing a target invalidates every task that wrote to it. Excess credits are summed per task so a missing payment cannot conceal an overpayment.
- Use 1–500 tasks, 1–100 target choices per task, at most 2,000 effects and a file no larger than 1 MiB. Quantities are integers from 1 to 1 billion. IDs use 1–64 ASCII letters, digits or `_./:-`, starting with a letter or digit.
- This tests recorded effects. It does not connect to an agent process, determine whether the log is complete, or assess free-form answers. Both built-in simulations use three scripted actors, fixed ordering and virtual time. No live transactions are performed.

The simulator defines task fixtures and request policies in `src/scenarios.ts`. The engine injects faults and snapshots the ledger. Both the dashboard and CLI use `src/trace.mjs` for validation and scoring.


## Develop

Use Node 22.19 or later in the Node 22 series and npm.

```sh
npm ci
npm test
npm run dev
```

Run `npm run build` to type-check and build the Vite app plus the standalone file in `dist/AgentArena.html`. To run the end-to-end browser checks after building, install the Playwright browser with `npx playwright install chromium` and run `npm run test:ui`.


## Live rooms with Convex

The downloadable demo runs locally and includes fault reports. To enable shared rooms, use Node 22.22 or newer and install the backend from the repository root.

```sh
npm ci --prefix cloud
cd cloud
CONVEX_AGENT_MODE=anonymous npm run dev
```

Leave Convex running and open a second terminal in the repository root. Substitute the actual local URL printed by Convex if its port differs.

```sh
VITE_CONVEX_URL=http://127.0.0.1:3210 npm run dev
```

Choose **Share live**, then **Watch in a new tab**. Select Refunds and run the baseline. The viewer subscribes to the server-computed event, ledger and score. Change faults or replay recovery to see both tabs update. The owner can end the room. Anyone with its viewer link can watch until the room ends or expires after one hour. Refreshing the host drops its in-memory control key. Local URLs work on the same computer. Sharing across devices needs a hosted frontend and Convex deployment.

The client publishes the built-in scenario settings, playback status and event index. Convex calculates the result rather than accepting client-supplied scores. Imported traces remain in the browser. **Verify on Convex** checks both policies against the cached server benchmark. Before public hosting, add room-creation quotas and production access controls.

## How the diagnosis works

A Mastra workflow enumerates 16 scenario and fault combinations. It reruns each baseline once per active fault, dropping one fault at a time, then ranks the effects by excess credits, correct tasks and duplicates. The browser reads this precomputed report, including when offline. Effects can overlap. This is a controlled simulation, with no paid model requests.

```sh
npm --prefix cloud run check
npm --prefix cloud run reports
npm test
npm run build
VITE_CONVEX_URL=http://127.0.0.1:3210 node tests/live.mjs
```

The last command requires the local backend. It checks host and viewer updates, rejected controls, benchmark results and room cleanup. CI regenerates the reports and checks for stale outputs. See [the Build Break log](hackathon.md) for implementation evidence.
