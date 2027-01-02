# Hackathon log

- **Project:** AgentArena
- **Event:** Build Break
- **What it does:** Checks refunds and warehouse movements, compares model decisions and reports readiness and regressions.
- **Live app:** https://polished-fly-694.convex.site/
- **Repo:** https://github.com/sagarbpatel31/AgentArena
- **Frontend:** Convex static hosting
- **Convex deployment:** https://polished-fly-694.convex.cloud
- **Components:** none
- **Partner stack:** convex, daytona, mastra, anchorbrowser, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, scheduling, realtime subscriptions, file storage, HTTP actions
- **Auth:** none
- **AI models:** llama3.1:8b via Ollama and llama.cpp, gemma3:4b via Ollama
- **Started:** 2026-12-28T10:34:46Z
- **Last updated:** 2027-01-02T03:37:38Z

## Partner evidence

- **Convex:** Audience rooms accept each race once and compute both policy scores on the server (`cloud/convex/arenas.ts`). Hosted policies and anonymous public profiles use server scoring and indexed deduplication (`cloud/convex/profiles.ts`, `src/Workbench.tsx`). Spectators vote on round two and hosts can save unique decision paths in standings (`src/MatchLive.tsx`). An HTTP action serves the demo from storage (`cloud/convex/http.ts`, `cloud/convex/site.ts`). The match viewer subscribes to server-computed scores (`cloud/convex/matches.ts`, `src/MatchBoard.tsx`). The deployed demo passed all 16 benchmark comparisons and a concurrent eight-ballot test (`cloud/check-demo.mjs`). Recomputes the ledger for read-only live rooms, expires sessions and verifies paired benchmark results (`cloud/convex/rooms.ts`, `cloud/convex/benchmarks.ts`, `src/Live.tsx`).
- **Daytona:** The v1.4 live sandbox verified 480 SQLite ledger comparisons and 108 duel checks, then was deleted. Build tooling runs an independent Python judge inside a temporary v2 sandbox and compares 108 cases with the TypeScript scorer (`cloud/judge/check.mjs`, `cloud/judge/check.py`, `src/duel.ts`).
- **Mastra:** Llama proposed a single transaction for both new-request races (`cloud/repair.mjs`, `examples/repairs.json`). The incident advisor selects repairs and the simulator checks the suggested tool (`cloud/advisor.mjs`, `src/advice.ts`). Llama generates bounded refund and inventory scenarios for model battles (`cloud/lab/battle.ts`). Both models make structured decisions in `cloud/lab/duel.ts`. Agent and validated tools run the local refund challenge (`cloud/lab/agent.ts`, `src/AgentLab.tsx`). Build-time workflow runs fault isolation and ranks impact for the offline and connected interfaces (`cloud/workflows/impact.ts`, `src/impact.json`, `src/Live.tsx`).
- **Anchor Browser:** A live capped session used native navigation, a click and screenshots after the socket returned HTTP 403. Local OCR confirmed four outcomes, including both sides of the concurrency test (`cloud/browser/native.mjs`, `examples/anchor/`). The runner ended the session.
- **Sentry:** An opt-in CLI sends aggregate failure counts using the SDK envelope format. A local HTTP receiver verified delivery and redaction. No live Sentry event was sent (`cloud/sentry.mjs`, `cloud/tests/sentry.test.mjs`).

## Log

### 2026-12-28 - 9fb30b3
Built a deterministic simulation with lost confirmations, stale inventory and worker crashes.
Added playback, fault controls, history, JSON traces and a comparison against the other recovery policy.
Covered all 16 configurations with tests and added an optional Convex verification path.
Times come from local work before the first commit.

### 2026-12-28 - b4d8783
Added a refund scenario with stale approvals and duplicate writes. One evaluator now checks simulated and imported actions (`src/scenarios.ts`, `src/trace.mjs`).
Added a local JSON importer and CLI, extended the optional Convex cache by scenario and added browser checks (`src/TraceAudit.tsx`, `scripts/audit.mjs`, `cloud/convex/benchmarks.ts`, `tests/browser.mjs`).

### 2026-12-28 - a104fac
Added read-only live rooms backed by Convex and tested host and viewer clients against a local backend.
Used a Mastra workflow to generate 16 fault reports for the Explain failures control.
The simulated refund case isolates 50 excess credits from the lost confirmation and 40 from the outdated approval.

### 2026-12-29 - 68982ec
Ran Llama locally through Mastra and captured tool decisions for three simulated refunds (`examples/llama-refunds.json`).
The recorded decisions issued 150 credits. Replaying them with approval checks and duplicate protection issued the approved 110.
Added interactive decision edits, raw and guarded JSON exports, and regression checks for all 63 paths and Convex room expiry (`src/lab.ts`, `tests/lab.test.ts`, `cloud/tests/rooms.test.mjs`).

### 2026-12-29 - b8ab284
Tested a three-round model duel on local Ollama through Mastra. Llama and Gemma each scored 2/3 on the stale-approval run and 3/3 with the guard.
Confirmed live Convex updates in a second browser tab, guarded replay and link revocation. Added automated local integration tests in `tests/duel-live.mjs`.
Compared 108 results with an independent local Python implementation. Added an optional Daytona sandbox runner in `cloud/judge/check.mjs`. Cloud verification was pending at this point.

### 2026-12-30 - 7536ca5
Migrated the sandbox runner to Daytona v2 and executed the Python judge on a live sandbox. All 108 results matched the local TypeScript scorer, including the per-order amounts. Confirmed the sandbox reached the destroyed state after deletion.
Added regression tests for boot failures, process errors, invalid results and cleanup errors (`cloud/tests/judge.test.mjs`).

### 2026-12-30 - a9d2494
Tested the spectator vote in two tabs. Changing a vote selected the current quote and both recorded paths scored 3/3. The saved replay reopened after the host revoked the room.
Ran both local models with a spectator-selected stale quote. Each issued 150 credits. Guarded replay issued 110 and matched all three approvals.
Served the demo from local Convex storage and verified the page after two deployments (`scripts/deploy-demo.mjs`). Public hosting is pending.

### 2026-12-30 - 261fdcd
Added per-order explanations for duplicate and stale writes and a browser check that compares the displayed amounts across four replay views. Added screenshots and a JSON report to CI.
Fixed the replay test to open an independent browser context. Covered Anchor session bounds, connection failure and cleanup with test doubles (`cloud/tests/anchor.test.mjs`).

### 2026-12-30 - b6a2afe
Deployed AgentArena to a Convex development deployment and verified the public site, simulator recovery, eight concurrent votes, a changed ballot, a 5–3 lock and room cleanup. Test runs stay out of the standings.
Added a three-round challenge against recorded Llama and Gemma decisions, shareable scorecards and guarded comparisons. Tested all 27 player paths under both policies (`src/Challenge.tsx`, `src/contest.ts`, `tests/contest.test.ts`).

### 2026-12-30 - 42dd979
Deployed v0.9 with a stable spectator channel, server-enforced 20-second voting and a replay that can swap the quote while preserving all six choices. A local 2–1 vote chose the current quote and saved path `1f120000` (`cloud/broadcast.mjs`, `src/Broadcast.tsx`).
Verified all 16 public benchmark pairs, concurrent ballots and revocation. Ran both local models on the stale quote. Both issued 150 credits and guarded replay brought each down to 110.

### 2026-12-30 - 1ebe930
Added a v1.0 walkthrough, policy search and per-task comparison for imported runs (`src/Inspector.tsx`, `src/diagnosis.ts`). The notification replay leaves the missing receipt unresolved. The CLI keeps the original failure status even when a replay passes.
Checked all 27 challenge paths against 16 policies, compared the refund fix with simulator recovery and tested up to 2,000 committed actions (`tests/diagnosis.test.ts`). Added a Convex comparison for the displayed refund metrics (`src/Verification.tsx`).

### 2026-12-31 - 6520921
Added a refund stress test that generates eight fault cases, searches eight safeguard combinations and replays each order. Convex scores and deduplicates saved setups and streams the latest eight to viewers (`src/stress.ts`, `cloud/convex/benchmarks.ts`, `src/StressHistory.tsx`).
Checked 5,184 combinations and captured four fresh Mastra decisions each from Llama and Gemma. Replaying those choices moved both from 2/8 to 8/8 simulated passes with approval checks and worker recovery (`tests/stress.test.ts`, `tests/stress-live.mjs`).

### 2027-01-01 - c42fe45
Added v1.2 Python and JavaScript recorders, local rankings and regression reports in the browser and GitHub Actions (`sdk/`, `src/Leaderboard.tsx`, `scripts/regression.mjs`). Both sample builds pass 1/2 cases. The missing delivery blocks the second build.
Verified 16 protected simulations and 48 tasks against the reference. A fresh local Mastra run with Llama repeated the 40-credit excess on the second refund. Regression-only checks distinguish this unchanged failure from a new one (`tests/reliability.test.ts`).
Verified the hosted v1.2 bundle, 16 public benchmarks, ballot replacement and room cleanup on the Convex dev deployment.

### 2027-01-01 - 6004aef
Added v1.3 live policy and operator-hosted model battles with read-only Convex spectators, six AI-designed cases per workflow and exportable decisions and ledgers (`cloud/convex/battles.ts`, `src/BattleArena.tsx`). The readiness score counts fully passed cases and lists fixes. Any failure puts deployment on hold (`src/readiness.ts`).
Captured 24 fresh model decisions across refunds and inventory with Mastra and Ollama (`examples/battles.json`). Verified live inventory scores over WebSockets, revoked the spectator room, and watched a refund match finish at 2/6 versus 6/6 on the hosted site.
Ran a separate fresh six-round model match against the development deployment with `npm run battle -- refunds --check`. Llama passed 3/6 and Gemma passed 2/6. Both stayed on hold. All six server scores matched the operator ledger and the temporary room was closed.

### 2027-01-01 - 4482a66
Added a shareable incident review for all six-round battles. In the featured refund case the original Convex ledger shows two 75-credit payments. A fresh Mastra retest on the same cases left all 12 decisions unchanged. With two enforced checks the simulated replay passes 6/6 per agent (`examples/refund-retest.json`, `src/IncidentReview.tsx`, `src/incident.ts`).
Checked all 588 results locally and on Daytona. The independent SQLite judge covers the six incident cases and 18 additional inputs with five actions and four guard combinations (`cloud/judge/check.py`, `cloud/judge/check.mjs`). The temporary sandbox was deleted.

### 2027-01-01 - 60628e7
Added trusted JavaScript and Python adapters in v1.5 and a 12-case workload with concurrent retries and crash recovery in v1.6. Verified 40 two-connection races in SQLite (`sdk/runner.mjs`, `cloud/judge/race.py`).
Built the guided v1.7 walkthrough, v1.8 AI review with replayed fixes, and v1.9 opt-in Sentry reporting. Captured the four live Anchor screens and checked the screenshots offline.
Deployed v2.0 hosted agent tests and public reliability profiles. The sample agent passed 6/12, approval checks passed 9/12, and an atomic commit policy passed 12/12. Confirmed duplicate publications return the same profile.
Ran a separate external Gemma 3 adapter and captured 16 decisions. Six refunds went unpaid. Llama proposed an atomic tool and the generated adapter passed all 12 synthetic cases (`examples/gemma-field.json`, `examples/gemma-advice.json`).

### 2027-01-01 - 69c9828, 339801a
Added the I1 warehouse workload and separate Convex rankings. The warehouse adapter passed 4/12, refreshing stock passed 8/12 and committing once per request passed 12/12. The 11-step walkthrough carries balances across a dispatch retry, cancellation and backorder (`src/inventory.ts`, `tests/inventory.test.ts`).
Compared recorded Gemma 3 and Llama 3.1 decisions on refunds and inventory. Each recording includes 32 tool decisions with timings (`examples/providers`, `src/Compare.tsx`). The Llama runs use the same local weights on Ollama and llama.cpp. OpenAI and Anthropic transports were tested with simulated responses only.

### 2027-01-01 - beb765a
Added two interactive home page walkthroughs for v2.2. The refund case shows how losing a receipt led to two payments. The warehouse case compares a cached order, a refresh and a single transaction against the same twelve cases. Added mobile menu, keyboard and replay tests (`src/Home.tsx`, `tests/browser.mjs`).
Verified local Convex subscriptions, spectator voting, a fresh Mastra duel and both local models on the eight stress scenarios. Each went from 2/8 to 8/8 with safeguards in replay. Rechecked the 16 protected benchmarks, 588 Python comparisons and 40 SQLite races. Sentry application reporting remains opt-in with a loopback receiver test.

### 2027-01-02 - 5a744d0, 4f3e459, 09638d3, 119093e and v3.0
Added eight concurrent cases per workflow. The example policies passed 12/12 original cases but only 5/8 refund races and 4/8 stock races. Both local Llama proposals passed 20/20 on retest. Checked all 250 three-event policies and executed the generated adapters against the SDK (`tests/breaker.test.ts`, `tests/repair.test.ts`).
Added live audience challenges with a 30-minute lifetime, a visual HTML report, JSON evidence, a guided retest and a captioned video workflow. The offline practice room uses the same scoring code. The submission draft includes a 70-second walkthrough (`SUBMISSION.md`).
