# Hackathon log

- **Project:** AgentArena
- **Event:** Build Break
- **What it does:** Tests airline and refund workflows under faults and audits committed actions from external agent runs.
- **Live app:** not deployed
- **Repo:** https://github.com/sagarbpatel31/AgentArena
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex
- **Convex features:** schema, tables, indexes, mutations
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-28T10:34:46Z
- **Last updated:** 2026-12-28T10:56:17Z

## Partner evidence

- **Convex:** Optional server-side recomputation of paired outcomes, cached by fault combination. Off by default and unverified against a live deployment (`cloud/convex/schema.ts`, `cloud/convex/benchmarks.ts`, `src/Verification.tsx`).

## Log

### 2026-12-28 - 9fb30b3
Built a deterministic simulation with lost confirmations, stale inventory and worker crashes.
Added playback, fault controls, history, JSON traces and a comparison against the other recovery policy.
Covered all 16 configurations with tests and added an optional Convex verification path.
Times come from local work before the first commit.

### 2026-12-28 - b4d8783
Added a refund scenario with stale approvals and duplicate writes. One evaluator now checks simulated and imported actions (`src/scenarios.ts`, `src/trace.mjs`).
Added a local JSON importer and CLI, extended the optional Convex cache by scenario and added browser checks (`src/TraceAudit.tsx`, `scripts/audit.mjs`, `cloud/convex/benchmarks.ts`, `tests/browser.mjs`).
