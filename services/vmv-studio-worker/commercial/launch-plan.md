# VMV Viral — launch gates for 100 customers
Owner direction 2026-12-12. Release target is 100 active customers, not 100 simultaneous renders. No real billing, public OAuth or social publishing until gates pass.
## 0 — scope
- ChatGPT is primary creator UI: style, idea, one responsive editable draft, quote, explicit approval, progress, result/library, support.
- Web: account, membership, prepaid credits, own library, social connections (beta), support, legal, documentation. Legacy studio/owner channels/admin remain isolated.
- Paddle proposed USD 4.99/month plus prepaid credits. No prices or credit packs activated; confirm actual costs, Paddle approval, refunds, taxes and regional terms. No sales, upsells or checkout in ChatGPT; validate public app eligibility.
- Deliver valid media to agreed technical spec. No automatic artistic re-generation; new request/new credits. Definitive technical failure -> release/refund credits; ambiguous provider outcomes -> review, not retry. Major mismatch -> support review. No guaranteed virality or artistic perfection.
- Multiple VMV customers and multiple independently authorized social destinations. Every destination is verified with provider OAuth and bound to customer; no owner tokens shared.
- Social upload/scheduling is beta, no guarantee of external availability. Facebook Pages only initially, not personal profiles. User approves exact script before generation and exact finished media, destination and all metadata before publishing. No bulk posting.
## 1 — identity and storage
Separate staging Supabase project and secrets; verified account subject, OAuth 2.1 with PKCE, audience/scopes, revocation; data isolation across REST, MCP, jobs, tickets, connections and storage. Private bucket, short-lived signed URLs, object checksums/size, no arbitrary path. Deletion/export, retention and backup/restore drill. Test Alice/Bob, direct object URLs, guessed IDs, revoked/expired tokens. No public app until passed.
## 2 — Paddle and credits
Server-generated checkout intents; allowlisted price IDs and credit grant amounts; verified raw-body webhook signatures; event and transaction idempotency; handle out-of-order subscription events and adjustments/disputes. Sandbox tests, reconciliation, freeze disputed accounts and human review. Quote binds authenticated subject, exact script/options and cost; reserve atomically, settle on media delivery. No paid generation before price/cost test and operational caps.
## 3 — engines and performance
Wire production worker to claim/renew/finish; private job-scoped artifacts; validate actual engine inputs, output dimensions/audio/duration and playback. Separate CPU rendering from external AI calls; cap each provider, record latency/cost per stage and queue wait. No automatic paid retries. Aim p95 wait <30s, simple video <2min, normal <5min, complex <10min (targets not guarantees). For 100 active x60/month = 200/day; test 3x sustained mean and 20 simultaneous requests, then increase to 2,000/day/1,000 active before onboarding beyond capacity. Track p50/p95/p99, failure rate and cost; pause admissions before backlog compromises existing customers. Build admin scale controls with hard spend ceiling, not browser secrets.
## 4 — widget and support
Native responsive widget: styles/capabilities, one editable draft, signed quote, generation status, preview/download, support ticket. Mobile/desktop, keyboard navigation, dark/light, accessible labels, no deceptive progress. ChatGPT tickets require explicit user confirmation, only account/job metadata plus customer text, no tokens or private logs. Web ticket list/thread, status, staff queue, replies, escalation, audit history. Publish actual support contact and privacy/terms before launch. No fictitious ticket or SLA.
## 5 — social beta
Separate OAuth grants per customer/destination; encrypt tokens, refresh/revoke, user disconnect; verify channel/page, scope and destination at dispatch. Initial limits: YouTube 2/day, Facebook 3/day, both per user AND destination, plus actual app-level quotas and internal global budget; 30-day scheduling horizon; prevent duplicate media and replay; queue review on unknown provider result. Explicit approval per video and destination: immutable hash, title/description, date/timezone, visibility, audience, AI disclosure as required, rights/terms certification. Disable both platforms by default until compliance checks. YouTube compliance audit, quota extension if required, actual upload audit; Meta App Review and permissions, test Pages and rate limits. Respect platform-required disclosures and user choice; never bypass quotas via projects. Actual global quota accounting must happen at upload/dispatch, including scheduled uploads sent early and attempts with unknown outcome. Cancel pending publications on revoke. No claims of platform approval.
## 6 — launch and audit
Complete security, billing, storage, load, UX, social compliance, moderation, abuse, support and incident playbook. Private beta 10–20 users, then 50, then 100 after measured gates. Publication beta can be disabled independently. Audit both repos + staging + live config + external approvals. Explicit release decision, rollback and emergency stop. At 100 customers prep 1,000, at 1,000 prep 10,000 based on queue/usage, not just registration count.
## Primary policy sources (checked 2026-12-12)
- https://developers.openai.com/plugins/plugin-guidelines
- https://developers.openai.com/plugins/concepts/ui-guidelines
- https://developers.google.com/youtube/terms/developer-policies
- https://developers.google.com/youtube/terms/api-services-terms-of-service/
- https://developers.google.com/youtube/data/guides/quota_and_compliance_audits
- https://developers.facebook.com/docs/resp-plat-initiatives/app-review/introduction
- https://developers.facebook.com/docs/graph-api/overview/rate-limiting/
- https://developer.paddle.com/webhooks/about/signature-verification/
- https://developer.paddle.com/build/subscriptions/provision-access-webhooks/
