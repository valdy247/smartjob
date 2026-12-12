# Commercial beta — isolated staging, not enabled
The legacy single-owner MCP and its data stay private. This directory introduces an isolated commercial schema and validation contract. Nothing in this commit exposes the schema or connects it to a live worker.
## Gates
1. Apply schema.sql only on a verified isolated staging database. Test service-role access, two auth users, quotas, duplicate requests, simultaneous claims, stale leases, reserve/refund and isolation. No default public grants; RLS is enabled with no browser policies.
2. Integrate Supabase Auth/OAuth 2.1 or an audited authorization server; validate issuer, audience, expiry, client and subject. Use verified subject for all reads and writes. Separate public client from owner routes; add revoke/deletion.
3. Connect Stripe test-mode checkout, portal, signed webhooks and idempotent credit grants. Never take plan, amount or balance from clients. Finalize prices and provider cost ceilings before enabling a catalog entry. Reconcile payment failures, cancellations and disputes. Web-only commerce; no upsells through MCP.
4. Implement worker that claims jobs using claim(), renews leases, validates engine-specific specs, renders into per-user private storage, verifies output then settles. Paid ambiguous failure -> review_required. Add cancellation and reconciliation. Do not retry provider side effects blindly.
5. Integrate account/profile, capabilities, draft/quote, explicit approved generation, status, signed download and library tools via separate MCP endpoint. Read-only profile tool. Test both standard MCP Apps bridge and ChatGPT mobile/desktop. All capabilities disabled until proved.
6. Approve quality using reference videos, visual inspection and measurable output checks, then private beta before official plugin review.
7. Remove admin-only controls from public navigation, not only CSS; guard all admin routes on server. No existing private assets copied into commercial storage without explicit migration.
## Local contract tests
node --test commercial/contract.test.mjs
## Proposed defaults
One silent free video per UTC day, no paid provider calls. Global cap of 20 jobs/day and zero paid budget. All rendering disabled until staging validation. Plan/prices not decided.
