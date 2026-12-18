# Host settings and provider credentials

Open **Settings** in Console. The applied revision comes from the host. Editing a value only creates a draft. Review shows the exact numeric changes and any interruption. The host refresh interval changes live. Webhook, MCP and installed app limits restart the server. Confirm the proposed revision with a recent owner sign-in. If another tab saved first, compare the latest values with your edited fields and review again.

The agent keeps checking for requests every two seconds and sends a heartbeat even when the refresh interval is longer. After a disconnect, check the receipt and applied revision before retrying. A failed readiness check restores the previous configuration. If power fails before the agent records success, it restores the last working file on startup. A recorded change is never submitted again by recovery.

Open **Services** and expand **Recent activity** under a provider to see recent tests and changes, including failures. **Revision history** lists the last 30 successful changes. Restoring the previous revision creates a new revision. The encrypted file keeps one previous snapshot, including replaced secrets. If the active file changes outside Console, review the restoration to discard external edits. If the server cannot start, recover the matching [encrypted kit](installation.md) offline. Never edit the files in `state` manually. See the [settings inventory](settings-inventory.md) for boot and recovery inputs.

## Shared services

Open **Services** in Console. A fresh installation uses PostgreSQL, a persistent local file volume, Inbox, in-memory caching and local diagnostics. Check the recorded status and last successful read, see which active apps have relevant grants, and follow the usage links. **Check again** repeats the inventory reads. Configuration checks do not send messages or prompt a model.

**Provider credentials** requires the host agent. Leave saved secrets blank to keep them. **Test only** probes the proposed connection without saving it. **Review change** lists the keys being replaced. Approve the server restart with a recent sign-in. The agent repeats the checks, writes an encrypted revision and checks readiness. On failure it restores the previous settings. The revision history and host activity omit credentials.

### Files and backup destinations

Choose Cloudflare R2 and enter the account ID, or choose Amazon S3 and enter the region. Supply a private bucket, access key ID and secret. Allow list, read, write and delete under the indicated prefix. EnvoyOS builds the HTTPS endpoint and verifies a temporary object by checksum, then checks that deletion worked. Configure browser CORS for file transfers. The edge reloads the Share policy when file storage changes.

- **File storage** uses `primary/`. Saving leaves local files in place. Open **Storage** to move them. Verify an upload and download before retiring old keys. Rotate keys on the same bucket. Move back to disk and release or wait out retained rollback copies before disconnecting. Disconnect leaves remote contents in place.
- **Backup destination** uses `recovery/` in a separate bucket with independent keys. The requested retention is 1–3650 days. This saves a verified destination for replication. It does not start replication, expire archives or replace an existing backup writer. Check **Backups** for actual recovery evidence. Keep a separate copy of local files and configure the [backup reader](installation.md#automatic-backups) for external files.

### Other connections

- **Telegram** checks the bot identity. Use a dedicated bot. After saving, open **Notifications** to check the webhook and link the intended chat. Inbox works without a bot.
- **Axiom** checks synthetic events across three datasets. See [cache and telemetry](request-settings.md) for read permissions, delivery limits and private Valkey.
- **Model access** guides you through providers, profiles, app grants and spending limits. Review usage before authorizing a paid probe.

**Disable** masks the deployment settings for a provider. **Use defaults** removes the override where applicable. Neither action revokes keys at a provider. Local diagnostics and Inbox remain available. Save a new recovery kit after changes. Keep it with the matching vault. Verify new keys before revoking old ones. Restoring a revision cannot undo external changes.

## Verify restored files

Restore the provider credentials and the matching bucket contents. Leave public routes, application writes and workers paused. Once PostgreSQL is available, run the following command in the **server** container on the restored portable or Dokploy installation. A recovery clone should use a separate copy of the bucket.

```sh
node apps/server/dist/Storage.js verify
```

The command reads the current provider settings, checks the file catalog and streams each live managed blob once. It compares the byte count and SHA-256 with PostgreSQL. It makes no changes. Allow for the cost of reading the entire collection. To check one installed app, append `--app <installation-uuid>`.

A successful run reports the number of verified blobs and their total bytes. A count of zero means there were no live managed blobs in scope. On failure, keep traffic paused, check the reported reason and blob UUID, restore the correct object version or credentials and run the full check again. The command omits object keys. It cannot verify unmanaged bucket contents, app-owned storage outside the catalog, or a database record missing from the restored snapshot.
