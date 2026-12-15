# VMV Production Core — v0.1, isolated staging

## Owner direction
Six independent production engines (A, B, C, Cartoon Lab, Visual Studio, Stickman). Each may prepare one active video outside the GPU queue. Only ready GPU stages enter the shared queue; an engine returns to the tail after a stage or retry. No GPU while waiting on ModelsLab, writing scripts, or uploading. Refill only after a verified final library receipt or a terminal block; the owner master switch and individual engine switches govern admission. No automatic publication. Do not restart or modify the current overnight production.

## Implemented in this branch
- Pure scheduler and accounting: 13 deterministic assertions/groups in core.test.mjs, executed against the reducer before committing.
- Single-host persistent SQLite state adapter (Node >=22.13); transaction serializes claims from multiple local connections, WAL + FULL sync. Database must be on a durable local volume, not ephemeral storage or network filesystem. The test in store.test.mjs is provided for execution in Node.
- Owner-authorized $10 maximum for **GPU accounting admission**, with integer microdollars, per-stage runtime/rate/boot+shutdown+fixed-fee reservation. No new work if reservation cannot fit. Real provider billing can exceed a reservation; on overrun freeze new work and record actual charge. Do not treat the local ledger as a provider spending limit.
- Stable event IDs; reject conflicting replays. Retain uncertain active lease and reservation after deadline until confirmed provider shutdown and actual billing receipt. Never launch a second paid GPU against an unresolved lease.
- One unfinished video per engine; stable topic key to reject exact duplicates; actual semantic deduplication requires topic planner.
- Stage retry up to three attempts, delayed and moved to tail; terminal failure releases that engine without deleting its sources. Completion requires verified artifact and library receipt. All completed videos private pending human review.
- Default master and all engines OFF. No provider calls or credentials in this code. No modifications to existing production files.

## Controller/executor contract (not yet connected)
1. Controller obtains an approved unique topic and prepares inputs, with CPU/remote work bounded and checkpointed. Begin one video for an enabled engine; enqueue only GPU-ready stages with source SHA and a whitelisted operation. CPU-only videos may complete directly after verified gallery delivery.
2. A trusted executor claims one stage, atomically reserving its worst-case compute/boot/stop/fixed fee. Rate, fixed fees and runtime come from verified provider quote, not an untrusted client. Use fresh random UUID lease and event IDs. The returned claim is a permit to prepare a launch, not proof that a provider instance exists.
3. Real provisioning must use an idempotent provider request key or search/reconcile a unique lease tag BEFORE any retry. Save provider reference as soon as known. A replay of a claim must never launch twice. Use provider-enforced max runtime and stop/delete watchdog independent of the worker. If such controls cannot be enforced, do not start paid GPU. Only short measured trials under the $10 cap after owner connects the GPU account.
4. Run only allowlisted task implementations in isolated containers. Verify input/output bytes and SHA, time limit, licensing and expected media properties; no arbitrary code execution on the GPU control host. Stop the GPU (or prove billed serverless execution ended); reconcile actual billed amount including storage/transfer/fees. Settle requires trusted verification; boolean fields are not proof by themselves. Ambiguous request or receipt stays held. The actual executor, watchdog and provider spend reconciliation are not implemented yet.
5. Integrate existing gallery only after full byte/metadata readback; use existing outbox email service for success and real failure. Keep Ready for Muse and publication manual. Existing overnight remains separate until validated cutover. Attach beach-follow outro only after its source is integrated and verified.
6. Next adapters: existing A/B/C and Cartoon Lab; then build Visual Studio and Stickman. No GPU migration unless it improves measured performance or quality. Stickman initial test: two characters, AI body animation, track identities/heads, face overlay + phoneme timing and occlusion masking. Only commercially usable dependencies/model weights.
7. Control panel and authenticated API, durable shared production database/queue and per-engine refill loop are future integration steps; SQLite prototype is single-machine only and state/event receipts grow over time. Archive/reconcile receipts and add semantic dedup before indefinite production. Do not enable master in live environment until all enabled adapters are validated.
8. Budget scope is GPU experiment only. ModelsLab subscription, storage, transfer, external AI and existing hosting are separate. No new paid APIs/subscriptions or GPU provisioning in this branch.

## Test
Node 22.13+:
```
node core.test.mjs
node --test store.test.mjs
```
No network or credentials needed. This is a scheduler foundation, not a GPU benchmark or a complete production cutover.
