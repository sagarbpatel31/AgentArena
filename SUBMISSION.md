# AgentArena · Can a passing agent pay twice?

[Try the challenge](https://polished-fly-694.convex.site/#break) · [Play with the audience](https://polished-fly-694.convex.site/#arena=H2-233) · [Source](https://github.com/sagarbpatel31/AgentArena)

## Short description

AgentArena tests what an AI agent changes in a business system. A refund agent can pass every standard check and still pay twice. Give it a second worker, inspect the duplicate payments, then verify a proposed fix against the original and new tests. Judges can choose the next failure together in a live Convex room.

## Walkthrough and narration

| Time | Action | What to say |
| --- | --- | --- |
| 0–14s | Open **Break my agent** | A customer asks for one refund. Our policy checks the amount and recipient. It passes all twelve tests. Would you deploy it? |
| 14–28s | Run the eight races. Select **New refund**. | Two workers both see an empty ledger. Each pays 80 credits. That mistake happens in three cases, adding 135 extra credits across the simulation. |
| 28–42s | Apply the repair and compare the two traces. | Llama proposed one change. Check and save the payment together using the same request ID. The second worker now finds the first receipt. |
| 42–56s | Show 20/20. Switch to inventory and select case five after running the races. | All original tests still pass. This also matters in warehouses. West has four units and two workers reserve six. |
| 56–63s | Choose a case in **Play audience battle**. | Judges can choose a failure on their phones. Convex orders the rounds and scores both policies on exactly the same cases. |
| 63–70s | Open the visual report. | Take this evidence to staging and check that the real system also records exactly one write. |

## Live demo checklist

1. Open the connected site in a regular browser and select **Host live battle** in the audience room. Share the invite link. Keep the host tab open.
2. Ask a second person to select **New refund**. The original earns zero and the single-commit policy earns one. The same case can only score once.
3. End the battle from the host tab. If the network fails, use the standalone HTML practice room and the captioned MP4 from the release workflow.
4. Show the [recorded model comparison](https://polished-fly-694.convex.site/#compare) if asked about model behavior. The policy experiment is deterministic. The two example repair suggestions were generated locally with Llama 3.1 via Mastra. The website replays those suggestions and verifies them locally.

## Evidence and limits

Convex hosts the page, stores rounds, recalculates scores and expires rooms. Mastra supplies structured repair proposals. See the [build log](hackathon.md) for the separate Daytona judge run, archived Anchor Browser checks and opt-in Sentry receiver test. All payments and inventory movements are simulated. A perfect score applies to these cases only.
