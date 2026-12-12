# Commercial beta — isolated staging, not enabled
The private owner MCP stays unchanged. Follow launch-plan.md for gates and storage-runbook.md. schema.sql + schema-002.sql + schema-003.sql are candidate migration sources for an isolated test project, never production without verification. Contracts, tool dispatcher, signed quotes, support, social approval, Paddle validators and capacity logic are not a deployed service.
## Authentication decision
Prefer Supabase OAuth 2.1 (official discovery/DCR/PKCE) if it can issue resource-bound access tokens and client-specific permissions with a verified active session. Verify against ChatGPT host before committing; provider default claims alone are not sufficient. Build consent UI, allowlisted registered clients or validated DCR, resource audience, revocation, consent and user provisioning. auth-contract.mjs is a fail-closed adapter, not an OAuth implementation. See https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication and https://developers.openai.com/plugins/build/auth.
## Next blocking work
- Provision dedicated staging, apply/test migrations, RLS, auth and private storage. Implement actual HTTP/MCP transport with tool descriptors/resources and per-request verified session; ensure no legacy route is exposed.
- Wire worker with actual supported engine-specific validation, claim/renew/render/probe/upload/finish_verified, cancellation and reconciliation. No automatic paid re-generation.
- Implement Paddle sandbox checkout, webhook receiver and independent API verification, membership lifecycle, adjustment/refund/dispute reconciliation, portal and price/cost calibration. Do not activate real billing.
- Register support UI resource and implement staff queue/replies, web customer auth and session management. Add pagination, privacy/data deletion and notification.
- Implement Google and Meta OAuth separately, encrypted grants and safe dispatch with actual API quota counters, approval/audit and required platform disclosures. No upload/scheduling until approvals.
- Verify CI, dependency builds, SQL integration, mobile/desktop and end-to-end. Current CI failures are not resolved.
## Tests
node --test commercial/*.test.mjs
