# Durable gallery delivery

Staged in a separate branch; not deployed. Existing workers retain the exact final MP4 and registration manifest on a persistent mounted volume before requesting Supabase storage or registration. The dispatcher drains pending deliveries before starting new production. Hash verification reads the stored bytes, not just object metadata. Registration uses a stable video ID and existing SHA-based idempotency. A pending Cartoon delivery is nonterminal. Existing owner approval flags are preserved; delivery does not publish.

## Activation prerequisites
- Confirm or provision a persistent disk for the existing single Render worker. Do not use an ephemeral filesystem. Configure VMV_DELIVERY_MOUNT to its actual mount point (e.g. /var/data) and VMV_DELIVERY_SPOOL to a dedicated subdirectory (e.g. /var/data/vmv-delivery). The code fails closed if the mount is absent, and stops starting jobs when available disk space is below 128 MiB.
- Review the current release and reconcile changes from other agents. Deploy only at an idle boundary, with the owner's approval of any additional disk charges.
- Run Docker regression checks. Validate a real authorized worker-produced MP4 using the private gallery, including a restart with a pending delivery. Confirm email receipts, actual storage bytes, and gallery playback before enabling normal production.
- Monitor pending deliveries and persistent disk space. Never delete the spool or requeue production to recover a delivery. Inspect partial staging folders and retained temporary files manually if a disk write itself failed. Superseded records and corrupt objects require operator review; the system never overwrites them automatically.
- Tests use mock storage/database operations, not a live deployment. External sandbox import is a separate transport and is not repaired by this worker patch. The previously rendered petroleum MP4 remains in its verified Vercel snapshot; it is not yet registered in the gallery.
