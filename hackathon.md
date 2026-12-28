# Hackathon log

- **Project:** AgentArena
- **Event:** Build Break
- **What it does:** Simulates three airline booking agents under faults and compares ticket integrity with recovery off and on.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex
- **Convex features:** schema, tables, indexes, mutations
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-28T10:34:46Z
- **Last updated:** 2026-12-28T10:42:53Z

## Partner evidence

- **Convex:** Optional server-side recomputation of paired outcomes, cached by fault combination. Off by default and unverified against a live deployment (`cloud/convex/schema.ts`, `cloud/convex/benchmarks.ts`, `src/Verification.tsx`).

## Log

### 2026-12-28 - working tree
Built a deterministic simulation with lost confirmations, stale inventory and worker crashes.
Added playback, fault controls, history, JSON traces and a comparison against the other recovery policy.
Covered all 16 configurations with tests and added an optional Convex verification path.
Times come from local work before the first commit.
