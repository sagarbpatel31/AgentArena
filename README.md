# AgentArena

AgentArena checks whether a tool-using agent changed the right thing exactly once. Run controlled failures in two simulated workflows, or audit committed actions from a separate application. The default dashboard runs offline.

## Try the 90-second demo

1. Download the **AgentArena-v0.2** artifact from a successful [GitHub Actions run](https://github.com/sagarbpatel31/AgentArena/actions), extract it and open `AgentArena.html`. Alternatively, build from source below.
2. Select **Refunds** and **Run simulation**. Atlas retries a committed 50-credit refund after losing the acknowledgment. Nova issues 80 credits using an outdated approval for 40. Echo issues the correct 20. The three approvals total 110, while the actual writes total 200.
3. Select **Run recovery**. Reusing the request identity and checking the latest approval prevents both errors. Inspect the event log, scrub the timeline and export the trace.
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


## Optional Convex verifier

The UI works without this service. From the project root, run the following in an environment with npm access and an authorized Convex development account.

```sh
cd cloud
npm install
npm run dev
```

Use the development deployment URL to set `VITE_CONVEX_URL` in the project root's `.env.local`, then restart Vite from the root. Keep credentials out of browser variables. Finish a run and select **Verify on Convex**. The client sends the scenario ID and three fault flags. The server computes both outcomes using the same engine and caches one row per scenario and fault combination in an indexed table. The client compares every metric. Increment the scenario version in `cloud/convex/benchmarks.ts` when changing the engine.

The cloud project has its own dependencies. The root build does not type-check it. The verifier is intended for local development. Test it against a real development deployment and add abuse controls before making the mutation public.

## Build Break progress

See `hackathon.md` for the build log. Remaining milestones include exercising the Convex backend, integrating a model-driven agent through a partner such as Mastra, and preparing a live demo.
