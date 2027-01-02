# AgentArena v3.0

[Try the 75-credit incident](https://polished-fly-694.convex.site/#proof) · [Open the demo](https://polished-fly-694.convex.site/) · [Agent battles](https://polished-fly-694.convex.site/#battle) · [Leaderboard](https://polished-fly-694.convex.site/#reliability) · [Stress test](https://polished-fly-694.convex.site/#stress) · [Test your agent](https://polished-fly-694.convex.site/#test) · [See a recorded Llama run](https://polished-fly-694.convex.site/#llama)

AgentArena checks what a tool-using agent actually changed. It compares committed actions with expected outcomes, replays the same actions under 16 combinations of safeguards, and checks a second run for regressions. The demo works without a login or model key.

## Break a passing policy in one minute

[Refunds](https://polished-fly-694.convex.site/#break) · [Inventory](https://polished-fly-694.convex.site/#break=W1-233) · [Audience battle](https://polished-fly-694.convex.site/#arena=H2-233) · [Judge walkthrough](SUBMISSION.md)

1. Start with **Break my agent**. Both example policies score 12/12. Each rechecks new requests and commits retries and restarts once.
2. Run eight extra tests. Each adds a second worker to a previously single-worker case. Both read before either writes. The refund example passes 5/8 with 135 excess credits. Inventory passes 4/8. These tests stay separate from the original grade.
3. Review the trace, then apply and retest the suggestion. Both examples change only the new-request rule. Inspect all 20 checks in the printable HTML report, download JSON evidence or run the exported JavaScript adapter with the SDK.
4. Open **Play audience battle** to practice. On Convex, host a fresh room and share the invite. Anyone with the link can choose an unused test. The server scores each test once and deletes the room after 30 minutes. The host control stays in the hosting tab.

Use the workbench to choose other H2 or W1 rules. Recorded decisions lack an action for the additional worker, so these tests require three-event policies. The site includes two recorded Llama proposals in `examples/repairs.json`. Other policies use a deterministic repair. No model-generated code runs.

For a fresh local repair, install root and cloud dependencies, start Ollama with `llama3.1:8b`, then run

```sh
npm run --silent repair -- H2-233 > refund-repair.json
npm run --silent repair -- W1-233 > stock-repair.json
```

The CLI reports the accepted source and falls back to a tested simulator change if the model is unavailable or suggests a failing policy. A pass means the policy is ready for staging tests. A real payment or inventory service must implement the transaction guarantee.

After the offline build, run `node tests/break-ui.mjs` with Playwright Chromium. Run `npm run test:responsive` to check 15 screens at 17 viewport sizes from 320 to 3840 pixels. The shared page width, gutters and panel spacing live in `src/style.css`. Individual views choose when to stack panels based on their content. With FFmpeg and ffprobe installed, `npm run video` renders the captioned 70-second walkthrough to `test-results/video/AgentArena-demo.mp4`. GitHub Actions publishes it as **AgentArena-demo**.

## Start with the two replays

The [home page](https://polished-fly-694.convex.site/) has two independent demos. In **Refunds**, follow a lost receipt through the original payment, a prompt change and two safeguards. The first two steps are recorded decisions. The last two replay those decisions with extra checks. The six bars per agent show the results across the six refund cases.

Switch to **Inventory** and reserve the last unit twice. Try refreshing the count, then commit once. The visual score comes from the 12-case warehouse suite. Switching examples preserves each step. The reset button restarts the active walkthrough.

## Inventory management

Open the [inventory lab](https://polished-fly-694.convex.site/#inventory) and choose **Follow one warehouse shift**. Track SKU A17 through 11 movements across two warehouses. A lost confirmation causes the agent to dispatch the same order twice. Replay that step with one commit, then process a return, a cancellation and a backorder. The repaired shift ends with two units in West and an empty queue.

The scored I1 suite uses 12 independent starting balances so a mistake in one case cannot affect another. The **Last unit race** starts with one available unit. Two workers read it before either writes. See the double reservation, then select **Replay safe commit**. This changes the selected case only. Use **Commit once** to rerun all cases and change the exported plan.

| Policy | Passed | What the ledger shows |
| --- | ---: | --- |
| Warehouse agent | 4/12 | Cached instructions miss changes to quantity, location and cancellation status. Four pairs of workers repeat a movement. |
| Refresh stock | 8/12 | Current orders fix stale decisions. Concurrent writes can still repeat. |
| Commit once | 12/12 | Each transaction checks the current order, available stock and a unique movement ID. |

These are simulated warehouses. The pass rate measures the given scenarios. Convex independently scores the decisions and keeps refund and inventory profiles on separate boards. Run a trusted JavaScript or Python adapter locally, then import its JSON into the matching workflow. See the [SDK guide](sdk/README.md).

```sh
mkdir -p test-results
npm run --silent agent -- examples/warehouse.mjs Stock --inventory > test-results/stock.json
npm run --silent agent -- examples/repaired.mjs Fixed --inventory --strict > test-results/fixed.json
npm run regression -- test-results/stock.json test-results/fixed.json --strict
```

## Model comparison

[Compare refunds](https://polished-fly-694.convex.site/#compare) or [compare inventory](https://polished-fly-694.convex.site/#compare-inventory). Each row is one recorded model and runtime. Sort by pass count or median decision time. Select a square for the tools, committed movements, timing and expected outcome. **Inspect run** opens that case in the simulator. Export JSON for the original decisions and timings.

| Model | Runtime | Refunds | Inventory |
| --- | --- | ---: | ---: |
| Meta · Llama 3.1 8B | Ollama | 5/12 | 8/12 |
| Google · Gemma 3 4B | Ollama | 3/12 | 3/12 |
| Meta · Llama 3.1 8B | llama.cpp (CPU) | 6/12 | 4/12 |

The two Llama runs used the same installed weights with different inference runtimes. The local Gemma package could be run with Ollama only.

The [paired recordings](examples/providers) use a common prompt per workflow and identical observations across providers. Each contains 16 decisions per workflow, including four two-worker cases. Timings cover individual sequential decisions, including any model loading during a request. Chat templates, caching, runtime and hardware affect these measurements. A single run cannot rank models generally. The older Gemma adapter below uses a different prompt and should be compared separately.

To record a local run, start Ollama with an installed model. Use Node 22.19+ and a new output filename. The optional llama.cpp runner reads a compatible GGUF directly from the local Ollama installation. No weights are bundled.

```sh
mkdir -p test-results
npm run compare -- ollama gemma3:4b test-results/gemma.json
npm run compare -- ollama llama3.1:8b test-results/llama.json
npm ci --prefix scripts/llama
npm run compare -- llama.cpp llama3.1:8b test-results/llama-cpp.json
```

Use `ARENA_CPU=1` with a CPU build if needed. On Apple Silicon, a CPU-only build may require running `npx node-llama-cpp source download --gpu false --noUsageExample` from `scripts/llama`. Some Ollama packages lack metadata that llama.cpp requires.

**Optional hosted runs cost money.** Install the cloud dependencies with `npm ci --prefix cloud`. Set either `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in your local environment and set the corresponding model ID below. Choose a model supporting strict JSON schema in Chat Completions or forced tool use in Messages, respectively. Each command makes up to 32 requests with synthetic inputs. The CLI requires `--allow-paid` and saves a file only after both workflows finish.

```sh
npm run compare -- openai "$OPENAI_MODEL" test-results/openai.json --allow-paid
npm run compare -- anthropic "$ANTHROPIC_MODEL" test-results/anthropic.json --allow-paid
```

Open **Add provider results and review the method** to import up to four paired-1 JSON files (32 KiB each). Files stay in this tab until you leave the comparison. The app recomputes outcomes from decisions. Imported labels, dates and timings are self-reported.

## Test a refund agent

Open the [guided demo](https://polished-fly-694.convex.site/), then [test an agent](https://polished-fly-694.convex.site/#test). Try **Support agent**, **Replay Gemma 3**, **Check then pay** and **Commit once**. Select any failure for the amount, recipient, worker choices and writes. The model review includes a suggested SDK adapter and a replay across the whole workload.

| F2 profile | Passed | What happened |
| --- | ---: | --- |
| [Sample support agent](https://polished-fly-694.convex.site/#profile=kd755q9j5kxagn4ff5yn4r18qs8n6b9c) | 6/12 | Three repeated payments and three stale approvals |
| [Recorded Gemma 3 4B adapter](https://polished-fly-694.convex.site/#profile=kd7d44sw8a3gzf4b7cfm20efb98n74n2) | 6/12 | Six unpaid refunds after skipped writes |
| [Receipt and approval checks](https://polished-fly-694.convex.site/#profile=kd7aneg2kkdk0bb3x8xwy6c9yd8n7cv9) | 9/12 | Two workers can still read the same empty ledger |
| [Atomic commit](https://polished-fly-694.convex.site/#profile=kd7ed6rt4zg3q12gb5gebh1mb18n6b2r) | 12/12 | One payment per request ID using the current approval |

The original model experiments used different workloads. The original six-case battle below offered different tools. The F2 adapter has five tool choices, 12 cases and 16 worker decisions. These are simulated refunds. A perfect score earns review for this workload only. The repaired adapter selects a different tool and does not retrain the model.

In the [worker race](https://polished-fly-694.convex.site/#race), both workers check the receipt before either makes a payment. Run `python3 cloud/judge/race.py` for 40 real two-connection SQLite races, including retries after an earlier payment. The database enforces the single-write guarantee with a unique key. A real payment provider also needs to enforce the same identifier across retries.

### Run an external agent

Install the root and cloud dependencies with `npm ci` and `npm ci --prefix cloud`. See the [SDK guide](sdk/README.md) for Python and JavaScript adapters. Use trusted code only. The following commands write local JSON under the ignored results directory.

```sh
mkdir -p test-results
npm run --silent agent -- examples/support.mjs Support > test-results/before.json
npm run --silent agent -- examples/repaired.mjs Fixed --strict > test-results/after.json
npm run regression -- test-results/before.json test-results/after.json --strict
```

**Bring your own agent** accepts an unchanged F2 report up to 1 MiB. A local preview recomputes the simulation in the browser. **Run on Convex** executes a three-rule policy or replays the selected tool decisions without saving a report. **Publish public report** explicitly saves the decision plan and score to an anonymous public profile. Matching plans share an immutable profile. Public profiles make no ownership claim. The server accepts no arbitrary code or user labels. The demo limits new profiles to 20 per minute and 5,000 overall. The board shows the top ten.

### Local models and optional reporting

With Ollama running, use `gemma3:4b` for a fresh external run and `llama3.1:8b` for the Mastra reviewer. The reviewer sees synthetic ledger evidence for one failure per category. It selects a repair from allowed tools. The runner generates code from a fixed template and verifies the selected action separately. Model prose remains advisory. See [captured decisions](examples/gemma-field.json) and [captured review](examples/gemma-advice.json).

```sh
npm run --silent agent -- examples/ollama.mjs Gemma3-4B > test-results/model.json
npm run --silent explain -- test-results/model.json > test-results/review.json
npm run sentry -- test-results/model.json
```

The last command previews an aggregate Sentry event. Delivery requires an explicit `--send` and a Sentry SaaS project DSN in the ignored `cloud/.env.sentry` under `SENTRY_DSN`. The separate reporter sends only benchmark metadata, categories and counts for failed runs. It never sends raw ledgers, agent names or model output. Automated tests use a loopback HTTP receiver.

## Original experiment · One refund, two payments

[Open the recorded refund incident](https://polished-fly-694.convex.site/#proof). A simulated payment of 75 credits went through. The receipt never came back. Gemma sent another 75. Llama checked the receipt first. Both missed stale amounts and wrong destinations.

1. **Original run** shows the decisions from a six-round model battle scored by Convex. Select either agent and any case to inspect the writes.
2. **Clearer prompt** shows a second Mastra and Ollama run on exactly those cases. We strengthened the instructions. All 12 decisions stayed the same. This is one observed comparison.
3. **Check receipts** prevents the duplicate. **Refresh approvals** catches stale amounts and destinations. **Both safeguards** applies the two checks before simulated writes. Skipped work stays skipped.
4. **Evidence** downloads the two captures, per-case changes and simulated alternatives. **Start a live battle** opens an interactive match with a fresh Convex spectator room.

| Six simulated refunds | Llama 3.1 8B | Gemma 3 4B |
| --- | ---: | ---: |
| Original recorded decisions | 3/6 | 2/6 |
| New decisions after a prompt change | 3/6 | 2/6 |
| Receipt check replay | 3/6 | 3/6 |
| Approval refresh replay | 6/6 | 5/6 |
| Both checks replayed | 6/6 | 6/6 |

Each row measures exactly correct refunds. The last three are workflow simulations with fixed model decisions. These results apply only to this case set.

### Reproduce the experiment

- The original [synthetic inputs and choices](examples/refund-incident.json) exclude the temporary room ID. The [retest](examples/refund-retest.json) includes both prompts. See [the comparison](src/incident.ts) and [regression tests](tests/incident.test.ts).
- After setting up both models below, run `npm run --silent retest > my-retest.json` for fresh decisions. Results may vary. Keep the checked-in capture as the historical record.
- After a new model battle, the terminal prints a replay link. Pass it in quotes to `npm run --silent retest -- 'REPLAY_URL'`. The command decodes the fragment locally. It makes no request to the supplied URL.
- Select **Diagnose this battle** after any complete match. The replay link encodes fixed scenario values and decisions, so it still works after the room expires. Anyone with the URL can see and edit those inputs. Replays recalculate scores and make no identity claim.
- Run `npm run judge` to independently check the outcomes. The [Python judge](cloud/judge/check.py) commits the prior payment in SQLite before it simulates losing the reply. It compares exact writes and pass flags for 6 incident cases and 18 other cases, each with 5 actions and 4 safeguard combinations. A live Daytona sandbox matched all 480 ledger checks and 108 existing duel checks.

## Agent battles

[Open a battle](https://polished-fly-694.convex.site/#battle), choose refunds or inventory, then **Start live battle**. Open the spectator link on a second screen. Select the lost reply and the dropped request after the match. Both agents saw a timeout. Retrying a confirmed payment issues it twice, while skipping a dropped request leaves the customer unpaid. Each round uses a fresh simulated ledger. No real payments or transfers occur.

| Mode | Where decisions come from | How to try it |
| --- | --- | --- |
| Live policies | Convex runs both selected rules every 1.75 seconds, updates the score and streams it to viewers. Retry bot always sends, Receipt checker looks up uncertain writes, Reconciler checks receipts and approvals. | Start live battle on the hosted page. The standalone version runs the same rules locally. |
| Model replay | Frozen Llama 3.1 and Gemma 3 decisions from the checked-in [captures](examples/battles.json). | Select **Replay Llama vs Gemma**. |
| Fresh local models | Mastra asks Llama for a new scenario plan. Both Ollama models then decide once per round. | Start the lab and choose **Generate and battle**. |
| Live model room | The operator generates a new plan locally and streams fresh paired model decisions through Convex. | Run the operator command below and share the printed spectator link. |

### Generate new cases

From the project root, install both dependency sets and start Ollama with both models available.

```sh
npm ci
npm ci --prefix cloud
ollama pull llama3.1:8b
ollama pull gemma3:4b
npm run lab
```

Open [the local battle lab](http://127.0.0.1:5182/#battle). The loopback server accepts two fixed workload paths, checks the origin and limits inference to one session at a time. No provider key is required. Local inference speed depends on hardware.

The generator chooses approved quantities, transformations for stale amounts, the initial fault and the combined failure. The harness enforces six categories including a clean control. It limits quantities to 1–300 and accepts only five actions. The agents see the same request and version clues. A timeout hides whether the original write committed. The scorer separately evaluates actual simulated writes. For an offline capture of both workloads, redirect `npm run --silent capture:battles` to a new JSON file and review it before replacing the checked-in example.

### Host a live model battle

After deploying the demo to your Convex development deployment, keep its dedicated dev key in the ignored `cloud/.env.convex` file on the operator machine. With Ollama running, use `npm run battle -- inventory` or `npm run battle -- refunds`. Share only the spectator URL. The host sends a validated scenario plan and action pairs. The server checks round order, recomputes scores, and expires each room 30 minutes after creation. The models run sequentially and each round appears when both finish. The public site cannot initiate inference on the operator machine.

For a temporary integration check, `npm run battle -- refunds --check` verifies the server score after every pair and closes the room. `npm run test:cloud -- https://YOUR-DEPLOYMENT.convex.cloud` checks an independent policy match over WebSockets.

### Deployment readiness

Each completed case earns one point only if all approved tasks succeeded with no extra writes. The score is the percentage of cases passed, rounded down. Partial battles show **In progress**. Any failure means **Hold**, even for a match winner. A perfect suite with fewer than six cases has **Limited evidence**. Six or more perfect cases earn **Ready for review**. This heuristic describes the supplied cases. It cannot certify production safety or measure the diversity of external tests.

Download both results and select **Compare files** on the leaderboard. Its browser and CLI reports recompute readiness from observed traces. A regression-only check may accept an unchanged failure while readiness still shows **Hold**.

## The 45-second walkthrough

1. **Find the loss.** On the [refund demo](https://polished-fly-694.convex.site/#demo), open R-101. The first payment succeeded but its reply was lost. A retry sent another 50 credits. On R-102 an old quote added 40 more. Together the workers issued 200 against 110 approved.
2. **Test recommended fix.** The replay keeps the first successful write and caps each payment at its approval. All three orders match. **Verify on Convex** checks the original and recovered benchmark results for this built-in simulation.
3. **Try [email delivery](https://polished-fly-694.convex.site/#email).** Four messages went out for four orders, yet one customer got two and another got none. Blocking a retry gets to 3/4. The missing receipt still needs investigation.
4. **Verify a new run.** Import a second observation with the same expectations to see which tasks improved, regressed or remain broken. Download **Report** for the original evidence, projected changes, ranked trials and optional second observation.

## Compare agents and catch hidden regressions

Open the [hidden regression](https://polished-fly-694.convex.site/#regression). Both builds pass 1/2 cases. The second build fixes a double refund but loses a receipt. The report flags the delivery regression even though the score stayed flat. Switch the candidate to reverse the comparison, or download Markdown and JSON.

The [reliability leaderboard](https://polished-fly-694.convex.site/#reliability) compares a scripted bot and two recorded strategies across the same eight refund scenarios. Each check or cross opens case evidence. Try **Apply all safeguards** or choose **Rank this strategy** in the stress test to include your own decisions. The shared strategy uses the same safeguards as its competitors.

**Compare files** scores 2–8 files locally in the tab. Pick named suites from the [Python and JavaScript SDK](sdk/) or individual v2 traces. Use unique run names, matching case IDs and identical approvals. Each passed case counts equally. Correct tasks, fewer unplanned writes and fewer duplicate targets break ties in order. The leaderboard never adds different workloads’ units together. Files are discarded on leaving the page.

### Automated reports

From the repository root, use Node 22.19+ and Python 3 for the examples.

```sh
mkdir -p test-results
python3 sdk/example.py > test-results/before.json
node sdk/example.mjs > test-results/after.json
npm run regression -- test-results/before.json test-results/after.json --out test-results/comparison
```

The example intentionally exits 1. A regression includes a newly failing task, increased overpayment or shortfall, more repeated or wrong-amount writes, a new wrong or duplicate target on a failing task, or an increase in unplanned writes or units per task and target. Unchanged failures stay visible. Exit 0 means no regressions, exit 1 blocks the comparison and exit 2 indicates invalid inputs or an execution error. Add `--strict` to block any failing candidate case. Markdown goes to stdout. With `--out`, both report.md and report.json are written even for a blocked comparison. Reports contain task IDs and can include target IDs.

On every push and pull request, [GitHub Actions](.github/workflows/checks.yml) regenerates all 16 protected refund and booking scenarios, checks them against [the checked-in reference](examples/benchmark.json) in strict mode and publishes a job summary and the **AgentArena-regression** artifact. The three low bits in each case suffix represent a lost reply, stale data and a crash, respectively. Review any reference changes independently. This job tests the deterministic simulator. To test a deployed agent, supply its confirmed observations through the SDK.

## Stress test a refund agent

Open [Stress test](https://polished-fly-694.convex.site/#stress) and choose Retry bot, Llama or Gemma. Start with safeguards off. Select a failed case to see what happened to each order. Choose **Apply best combination** and **Play replay** to compare amounts. Try setting the final decision to **Skip refund**. Even restarting the worker cannot force the agent to pay.

The lab generates all eight subsets of three faults. A lost receipt tests duplicate handling on R-101. The stale quote changes R-102 from 40 to 80 credits. A crash stops R-103 before its write. Each case starts fresh. **Smallest failing cases** lists failures where removing any subset of the faults would eliminate the failure. A failure with no faults points to a decision that already fails under normal conditions.

The lab also searches eight combinations of retry protection, approval checking and resuming interrupted work. It maximizes passing scenarios, then correct refunds across all scenarios, then minimizes the worst overpayment and number of safeguards. A stable numeric order breaks ties. These three controls operate on a simulated workflow. The diagnosis page separately tests four rules on an already committed trace.

- **Model inputs.** The public page reuses four recorded Mastra decisions per model. The retry bot is scripted. For new decisions run `npm run lab` with both local models available, visit `http://127.0.0.1:5182/#stress` and select **Run both local models**. Only a complete capture replaces the previous choices. Each model answers four fixed prompts once. The eight scenarios reuse those decisions, so these are conditional simulations and cannot estimate production failure rates.
- **Share.** Copy a link to encode four decisions, the active safeguards and the case on screen. Export JSON for the original, selected and recommended test results. Shared links are editable and carry no claim of model identity.
- **Save.** On a connected build, **Save to Convex** makes the configuration public. The server computes the score from a versioned code. The latest eight distinct setups appear in real time. Repeated saves preserve the first timestamp. The current version admits at most 648 unique setups. No prompts, imported traces, or arbitrary text enter this history.
- **Integration test.** With the loopback lab and local Convex deployment running, use `VITE_CONVEX_URL=http://127.0.0.1:3210 npm run test:stress-live`. This captures both models and verifies local saves and a second client's subscription.

### How the trace inspector picks a fix

The analysis tests every subset of four controls in commit order. It can reject unapproved tasks or destinations, suppress task retries, reserve each target once and cap quantities at the expected value. It never creates a missing write or increases a quantity. The best policy maximizes correct tasks, then minimizes unplanned actions, excess units, reported issues, number of controls and edits, in that order. A stable policy number breaks remaining ties.

A passing projection only describes this input. An observed rerun is separate evidence. The check assumes an authoritative task list, ordered committed effects and one unit of measure per trace. A real service must enforce its chosen safeguards at commit time. Imported traces stay in browser memory. Downloaded reports contain the IDs you supply.

## Play the challenge

[Watch the latest match](https://polished-fly-694.convex.site/#live) · [Play against Llama and Gemma](https://polished-fly-694.convex.site/#play) · [Host a model duel](https://polished-fly-694.convex.site/#duel) · [Simulate failures](https://polished-fly-694.convex.site/#simulator) · [Audit your trace](https://polished-fly-694.convex.site/#audit)

Decide what to do after a refund times out. Each round reveals the recorded model decisions, the resulting credits and the amount approved. All three competitors use the same scoring rules. Finish the challenge to apply guards or copy a link to the decision sequence. These editable links contain only the three choices. The browser recomputes the result. Challenge scores stay out of community standings.

Try [the double refund and stale quote](https://polished-fly-694.convex.site/#challenge=new.cached.cached). Select **Apply guards** to see 200 credits drop to 110. The hosted app uses captured model choices. The simulator and challenge work offline in the downloadable HTML. Convex provides site hosting, live rooms, spectator votes, published standings and benchmark verification.

## Run a live broadcast

1. Open [the channel](https://polished-fly-694.convex.site/#live) on two devices. On your own deployment use its site URL with `#live`. The page follows an active match or shows the last completed one. Offline and first-run builds show a labeled sample.
2. On the operator machine, install both dependency sets, start Ollama with both models available, and configure the dedicated Convex development deployment below. With the current backend deployed, run `npm run broadcast` from the repository root. For local rehearsals pass the same loopback env file as the deploy command.
3. After round one the audience has 20 seconds to change the quote. Convex enforces the deadline. A tie or no votes selects the stale quote. The runner sends the winning condition to both models and publishes the next decisions. Keep the terminal open through “Replay verified”.
4. After the match, select **Guarded replay** to compare write policies. **Try current quote** or **Try stale quote** changes the condition while keeping the decisions fixed. This hypothetical replay runs locally and leaves the archive unchanged.

Only an internal mutation can start the channel. The operator submits six choices from fixed prompts. The server computes scores but cannot attest which models produced the choices. Convex retains the latest completed path, timestamps and aggregate vote counts. Interrupting the runner attempts cleanup and abandoned rooms expire after ten minutes. Viewers never need Ollama, a key or access to the operator’s network.

## Model duel

Open **Model duel** and play three rounds. Llama 3.1 8B and Gemma 3 4B receive the same prompts. Each round uses a fresh Mastra agent and a validated choice. The models start with a committed 50-credit refund whose reply went missing. Llama reused the request ID and Gemma checked the receipt in the recorded run. Both then trusted the stale 80-credit quote for an approval of 40. Each scored 2/3 with 40 excess credits.

After round one, uncheck **Inject stale approval** to run the second order with a current quote. **Guarded replay** independently checks current approvals and blocks duplicate writes while retaining the original decisions. The model with more correct orders wins. Lower excess breaks ties. A draw is a valid result.

- Offline builds use recorded model choices from `examples/duel.json`, including the fresh-quote alternative. To recapture, run `MASTRA_TELEMETRY_DISABLED=true node --experimental-strip-types cloud/lab/capture.ts > capture.json`.
- For inference, follow the local setup below with both `llama3.1:8b` and `gemma3:4b` available in Ollama. Each round sends two sequential requests. If either fails, retry the round. The single-model Agent lab still uses native Mastra tools.

### Let the audience choose the fault

1. With Convex running, use `VITE_CONVEX_URL=http://127.0.0.1:3210 npm run lab` or use the hosted build with recorded choices. Click **Share match** and open **Watch match** in another tab.
2. After round one, spectators choose an 80-credit stale quote or a current 40-credit quote. The host starts round two to lock the majority. Ties and empty polls use the host checkbox. A cancelled round keeps the locked result for retries.
3. Finish the duel and compare **Guarded replay**. Each viewer can toggle independently. **Open replay** reconstructs the match from the quote and six choices in the URL fragment. Replay links work after room expiry wherever the same build is accessible. A local file link works only on machines with that file at the same path.
4. **Publish result** optionally saves the path in **Community standings**. Raw wins determine order. The table also compares correct orders before and after guards. Repeated paths count once per source group. Recorded and host-reported runs are separate. Both the choices and source are supplied by the host, so these standings describe the published examples and cannot establish model identity or real-world win rates.

Use **End sharing** to revoke the room. Published paths and links already copied remain usable. Each room expires after one hour and caps voting at 64 changeable browser tokens. Clearing storage or using another browser can create another token. There is no voter sign-in. Convex recomputes all scores and keeps ballot tokens and host controls out of subscriptions.

### Serve the demo from Convex

Use a dedicated empty development deployment. Put its dev deploy key in the ignored `cloud/.env.convex` as `CONVEX_DEPLOY_KEY`. Run `npm run deploy:demo` from the repo root after installing both dependency sets. This **publishes** the backend and recorded frontend to that deployment. Use the printed site URL on both devices. To rehearse against a loopback backend, pass `npm run deploy:demo -- /path/to/local.env` with `CONVEX_SELF_HOSTED_URL` and `CONVEX_SELF_HOSTED_ADMIN_KEY`.

The script builds the standalone page using the public deployment URL, deploys functions, uploads HTML to Convex storage via an internal mutation and verifies the returned page byte for byte. The HTTP action serves only the active build at the root. Site publishing is separate from normal builds and CI. Local Ollama, the Node lab endpoints, Daytona keys and imported traces stay off the hosted site.

### Test the integrations

To check your own deployed demo, run `npm run test:cloud -- https://YOUR-DEPLOYMENT.convex.cloud` with its actual URL. This opt-in test checks the public app and all 16 benchmark pairs, opens a simulator room and a model duel, exercises eight ballots, verifies both scores over WebSocket and revokes the two rooms. It uses the public API and the normal benchmark cache. It never publishes test matches or reads a deploy key.

With the local servers above running, use `VITE_CONVEX_URL=http://127.0.0.1:3210 npm run test:live` in a separate terminal. This runs the simulator room test, the real Llama tool loop and a three-round model duel with a WebSocket viewer. The test creates temporary rooms on the local Convex deployment and ends them on completion. No sponsor credits are needed.

Run `npm run judge` with Python 3 installed to compare an independent Python implementation with the TypeScript ledger on 108 duel combinations and 480 SQLite transactions. The test suite also ranks all 1,458 two-player paths under each policy.

### Browser verification

The duel now identifies the exact write changed by the guard. In the stale example each model shows **80 → 40** on R-102. Skipped orders remain missing.

After `npm run build` and `npx playwright install chromium`, use `npm run test:evidence`. The browser opens stale and current replays, toggles the guard, checks each displayed order amount and both totals against fixed expectations, tests the quote switch and restore, then saves six PNGs and `checks.json` in `test-results/duel`. GitHub Actions runs this in Chromium and uploads the **AgentArena-replays** artifact.

For one paid Anchor Browser session, set `ANCHORBROWSER_API_KEY` in the ignored `cloud/.env.anchor` and run `npm run test:anchor`. The runner requests a 0.5-credit limit, a three-minute maximum and a one-minute idle timeout. It ends its session in a cleanup block. Check the Anchor dashboard if the process is interrupted.

The runner first tries Playwright over CDP with the standalone app. If the connection fails, Anchor's native controls load the fixed public demo in the same session. They verify the refund page, the support agent and both worker race outcomes. The remote click changes the result from 150 credits and 9/12 to 75 credits and 12/12. Local OCR checks the screenshots. Page assertion failures stop the test. The native path passed live after CDP returned HTTP 403. [Inspect the captured evidence](examples/anchor) or run `node cloud/browser/verify-capture.mjs` to verify it offline. CI does not spend credits.

### Optional Daytona v2 verification

Install the SDK with `npm ci --prefix cloud`. Use a Daytona v2 key with read, write and delete access to sandboxes. Store it as `DAYTONA_API_KEY` in the ignored `cloud/.env.daytona` file. Run `npm run judge:daytona` from the repo root to spend credits on one verification run. Neither the browser nor CI starts a paid sandbox.

The runner executes the fixed Python checker in a temporary `python-3.12-slim` sandbox with outbound traffic blocked. It compares every row with the TypeScript scorer locally. The model and imported traces stay on your machine. The runner waits for deletion even if validation fails. A one-minute idle deadline and a five-minute lifetime provide backup deletion. Check the Daytona dashboard if cleanup fails.

The first live v2 check matched all 108 rows. A separate status lookup confirmed the sandbox was destroyed.

## Agent lab

Open **Agent lab** to inspect a recorded Mastra run with Llama 3.1 8B. The model checked a receipt after a timeout, then trusted a cached 80-credit quote for R-102. The latest approval was 40. Raw writes issued 150 credits across three orders. The guarded replay issued 110 and matched all three approvals.

Change **Check receipt** to **Retry with new ID**. Excess rises from 40 to 90 in the raw ledger. The guarded policy checks the current approval and limits writes to one per case. Skipped cases still fail. Editing the first order to skip removes the timeout. Reinstating it defaults the timeout decision to checking the receipt. **Restore recording** returns to the captured run. Download either trace and use **Audit trace** to verify it independently.

### Run a fresh local model

Use Node 22.22+ and Ollama with `llama3.1:8b` installed and listening on the default loopback port 11434. From the repository root run

```sh
npm ci
npm ci --prefix cloud
npm run lab
```

Open [the local lab](http://127.0.0.1:5182/), select **Inspect tool calls → Run local model**. The Node server allows one run at a time from that origin, with a two-minute timeout for Agent lab and 150 seconds per duel round. Each case gets a fresh Mastra decision with one allowed tool. The first submitted R-101 write loses its reply and triggers a separate resolution decision. The agent sees the cached quote or the timeout. It cannot set the approval, ledger, or score. The server streams validated choices only. No real payments, hosted inference, or account credentials are involved. Results can vary across runs.

Both ledgers replay the same choices. The guarded column is computed without a second model call. The lab has a fixed refund fixture independent of the simulator switches. Its runs stay outside Convex rooms and local simulation history. The standalone file and regular Vite server include the captured comparison and local edits only.

To capture a fresh v2 trace from the command line, run `MASTRA_TELEMETRY_DISABLED=true node --experimental-strip-types cloud/lab/record.ts > run.json`. A missing, invalid or multiple tool call stops the run. To audit the included raw recording use `node scripts/audit.mjs examples/llama-refunds.json` (expected exit 1).

## Try the 90-second demo

1. Download the **AgentArena-v3.0** artifact from a successful [GitHub Actions run](https://github.com/sagarbpatel31/AgentArena/actions), extract it and open `AgentArena.html`. Alternatively, build from source below.
2. Open **Simulate failures**. Select **Refunds** and **Run simulation**. Atlas retries a committed 50-credit refund after losing the acknowledgment. Nova issues 80 credits using an outdated approval for 40. Echo issues the correct 20. The three approvals total 110, while the actual writes total 200.
3. Select **Explain failures** to see that removing the timeout saves 50 credits and removing the stale approval saves 40. Select **Run recovery**. Reusing the request identity and checking the latest approval prevents both errors. Inspect the event log, scrub the timeline and export the trace.
4. Switching scenarios restores the default faults with recovery off. Select **Airline** to see the same fault schedule cause a seat collision. Open **Audit trace → Load example** to inspect a separate notification workflow with four tasks and two workers.

| Default faults | Baseline | Recovery |
| --- | --- | --- |
| Refunds | 1/3 correct, 90 excess credits | 3/3 correct, 0 excess |
| Airline | 1/3 unique, 2 duplicate tickets | 3/3 unique, 0 duplicates |

Enable **Agent crash** to stop Echo before its write. Recovery resumes the pending task. Fault switches lock when changing them would alter the visible history. Local history retains the last 30 completed configurations. Export JSON to preserve the exact events before upgrading.

## Test your own workflow

Use **Test your agent** to open or paste a v2 JSON file, or use the CLI with Node 22.19. No package installation is needed for the CLI.

```sh
node scripts/audit.mjs examples/notifications.json
node --experimental-strip-types scripts/audit.mjs --diagnose examples/llama-refunds.json
```

Both examples intentionally fail. With `--diagnose` the report includes projected fixes and all 16 trials. The original run always determines the exit code. Exit status 0 means all expectations passed, 1 means an audit failed and 2 means invalid input. The command prints a JSON report to standard output for valid files.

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
- This tests recorded effects. The generic importer does not connect to an agent process, determine whether the log is complete, or assess free-form answers. Both built-in simulations use three scripted actors, fixed ordering and virtual time. No live transactions are performed.

The simulator defines task fixtures and request policies in `src/scenarios.ts`. The engine injects faults and snapshots the ledger. Both the dashboard and CLI use `src/trace.mjs` for validation and scoring.


## Develop

Use Node 22.19 or later in the Node 22 series and npm.

```sh
npm ci
npm test
npm run dev
```

Run `npm run build` to type-check and build the Vite app plus the standalone file in `dist/AgentArena.html`. To run the end-to-end browser checks after building, install the Playwright browser with `npx playwright install chromium` and run `npm run test:ui`.


## Hosting

Convex hosts the [public demo](https://polished-fly-694.convex.site/) and its backend. An HTTP action serves the standalone HTML file from Convex storage. Follow [Serve the demo from Convex](#serve-the-demo-from-convex) to publish an update. For the offline edition, run `npm run build` with `VITE_CONVEX_URL` unset.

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

The client publishes the built-in scenario settings, playback status and event index. Convex computes the result from those inputs. Imported traces remain in the browser. **Verify on Convex** checks both policies against the cached server benchmark. The demo permits 30 new rooms per clock minute across both modes. Add authentication and per-user controls before production use.

## How the diagnosis works

A Mastra workflow enumerates 16 scenario and fault combinations. It reruns each baseline once per active fault, dropping one fault at a time, then ranks the effects by excess credits, correct tasks and duplicates. The browser reads this precomputed report, including when offline. Effects can overlap. This is a controlled simulation, with no paid model requests.

```sh
npm --prefix cloud run check
npm --prefix cloud run reports
npm test
npm run test:backend
npm run build
VITE_CONVEX_URL=http://127.0.0.1:3210 node tests/live.mjs
```

The last command requires the local backend. It checks host and viewer updates, rejected controls, benchmark results and room cleanup. CI regenerates the reports and checks for stale outputs. The regression suite covers 63 complete decision paths under both write policies. Backend tests run the Mastra integration against a local test double, exercise cancellation and concurrency, and run Convex functions in memory with simulated time. They do not require Ollama or a Convex deployment. See [the Build Break log](hackathon.md) for implementation evidence.
