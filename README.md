# AgentArena

Three scripted booking agents try to reserve the last three seats on flight AA 204. Inject a failure, see the actual ticket ledger change and replay the same scenario with recovery enabled. The simulation runs entirely in the browser by default.

## Try it

Open the standalone AgentArena.html in a modern browser. With the two default faults enabled, click **Run simulation**. A timeout causes Atlas to write twice and a stale read causes Nova to take the same seat. Only Echo has a unique ticket. Select **Run recovery** to repeat with safe retries and occupancy checks. Three travelers now have distinct seats.

Turn on **Agent crash** before Echo checks out to test worker recovery. A switch locks once changing it would alter the visible history. Scrub the timeline to inspect the ledger, filter the event log or export a completed JSON trace. The latest 30 completed runs stay in local storage when available.

## Develop

Use Node 22.19 or later in the Node 22 series and npm.

```sh
npm ci
npm test
npm run dev
```

Run `npm run build` to type-check and build the Vite app plus the standalone file in `dist/AgentArena.html`. To run the end-to-end browser checks after building, install the Playwright browser with `npx playwright install chromium` and run `npm run test:ui`.

## What the results mean

- A valid booking requires exactly one ticket for the traveler and exactly one traveler holding that seat.
- Each ticket after the first on a seat counts as one duplicate. A traveler with no ticket is missing.
- Baseline agents trust their observations. Recovery checks the seat when writing, uses one request identity per traveler, and resumes a crashed worker from its pending request.
- The fixed ordering and simulated timestamps make results reproducible. Duration is simulated time. These results measure the behavior of the scripted policies only. There are no live airline calls, LLM calls or concurrent processes.
- Run history stores configurations and reconstructs traces with the current engine. Export JSON to preserve exact event data before changing the engine.

## Optional Convex verifier

The UI works without this service. From the project root, run the following in an environment with npm access and an authorized Convex development account.

```sh
cd cloud
npm install
npm run dev
```

Use the development deployment URL to set `VITE_CONVEX_URL` in the project root's `.env.local`, then restart Vite from the root. Keep credentials out of browser variables. Finish a run and select **Verify on Convex**. The client sends three fault flags. The server computes both outcomes using the same engine and caches one row per fault combination in an indexed table. The client compares every metric. Increment the scenario version in `cloud/convex/benchmarks.ts` when changing the engine.

The cloud project has its own dependencies. The root build does not type-check it. The verifier is intended for local development. Test it against a real development deployment and add abuse controls before making the mutation public.

## Build Break progress

See `hackathon.md` for the build log. Remaining milestones include exercising the Convex backend, integrating a model-driven agent through a partner such as Mastra, and preparing the public repository and live demo.
