# Host settings and provider credentials

Open **Settings** in Console. The applied revision comes from the host. Editing a value only creates a draft. Review shows the exact numeric changes and any interruption. The host refresh interval changes live. Webhook, MCP and installed app limits restart the server. Confirm the proposed revision with a recent owner sign-in. If another tab saved first, compare the latest values with your edited fields and review again.

The agent keeps checking for requests every two seconds and sends a heartbeat even when the refresh interval is longer. After a disconnect, check the receipt and applied revision before retrying. A failed readiness check restores the previous configuration. If power fails before the agent records success, it restores the last working file on startup. A recorded change is never submitted again by recovery.

**Revision history** lists the last 30 successful changes. Restoring the previous revision creates a new revision. The encrypted file keeps one previous snapshot, including replaced secrets. If the active file changes outside Console, review the restoration to discard external edits. If the server cannot start, recover the matching [encrypted kit](installation.md) offline. Never edit the files in `state` manually. See the [settings inventory](settings-inventory.md) for boot and recovery inputs.

## Provider credentials

Open **Settings → Provider credentials** in Console on a host with the agent enabled. Sign in again if prompted. **Deployment defaults** means the server reads the deployment environment. Check Infrastructure to see whether a service is available.

**Test only** checks the values you submit and leaves the deployment unchanged. Leave a saved secret blank to keep it. Enter a replacement to rotate it. The review lists each choice without showing secret values. **Approve restart and apply** repeats the checks, saves encrypted settings, restarts the server and waits for readiness. An R2 change also updates the storage origin allowed by Share. If a restart or edge update fails, the agent restores the previous settings and retries startup. A change interrupted before completion rolls back when the agent resumes.

- **Cloudflare R2** requires an account ID, private bucket and read/write keys. The check lists a prefix. Verify an upload and download before retiring old keys. Rotation keeps the same account and bucket. Configure browser CORS separately. Configure the [backup reader](installation.md#automatic-backups) separately. Saving the provider alone leaves external files uncovered.
- **Telegram** checks the bot with `getMe`. Saving generates a webhook secret and the server registers the webhook in the background. Use a bot dedicated to this deployment. Check that a message arrives.
- **Axiom** requires a region, three OTLP datasets, a read token for logs and traces and an ingest token. The probe queries both readable datasets and submits empty OTLP batches. The server sends telemetry directly to Axiom. Check for new records after saving. Separate error reporting retains its original region.

**Disable** masks the deployment settings for that provider. **Use defaults** removes the override. Both restart the server. Neither deletes remote files, revokes keys or removes a Telegram webhook. Manage other S3 backends and Grafana through deployment configuration.

Save a new recovery kit after a change. Keep the kit and the matching vault together. After verifying the new credentials, revoke the old ones at the provider. Local rollback cannot revive revoked keys or undo remote changes.

## Verify restored files

Restore the provider credentials and the matching bucket contents. Leave public routes, application writes and workers paused. Once PostgreSQL is available, run the following command in the **server** container on the restored portable or Dokploy installation. A recovery clone should use a separate copy of the bucket.

```sh
node apps/server/dist/Storage.js verify
```

The command reads the current provider settings, checks the file catalog and streams each live managed blob once. It compares the byte count and SHA-256 with PostgreSQL. It makes no changes. Allow for the cost of reading the entire collection. To check one installed app, append `--app <installation-uuid>`.

A successful run reports the number of verified blobs and their total bytes. A count of zero means there were no live managed blobs in scope. On failure, keep traffic paused, check the reported reason and blob UUID, restore the correct object version or credentials and run the full check again. The command omits object keys. It cannot verify unmanaged bucket contents, app-owned storage outside the catalog, or a database record missing from the restored snapshot.
