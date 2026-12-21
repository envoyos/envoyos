# Store and share files

Each object belongs to an application and points to a private blob. Its ID and SHA-256 digest stay the same if you move the blob. Only matching bytes under the same owner and application share storage. Quotas count the full size of each version and derivative.

For a deployment, [choose a provider](#choose-a-provider) and [test recovery](../operations/object-backup.md) before storing irreplaceable files.

## Move files from Console

Portable installs keep files in a private volume mounted at `STORAGE_DIRECTORY`. The API signs transfers for up to five minutes. Every server role derives the signing key from the vault key, so a link signed by one role works on another and survives a restart until it expires. Without a vault key, links expire on restart. Request a fresh link and resume the same upload. Keep this volume with the database and include it in your recovery plan.

1. Open **Services** and connect a private R2 or S3 bucket. Check the endpoint and bucket, then verify the credentials. The file prefix is `primary/`. Configure backups separately with their own credentials and bucket.
2. In **Storage**, select **Move to bucket**. New uploads use the bucket immediately. Existing uploads finish where they started. The scheduler verifies each file’s size and SHA-256 before switching reads. The move continues when you close Console and resumes on restart. After a failure, check available disk space and credentials, then select **Retry move**.
3. To reverse the move, choose **Move back to disk**. EnvoyOS checks retained originals and copies newer files from the bucket. It retains old copies for seven days. To disconnect sooner, wait for all transfers to finish, then select **Release rollback copies** before disconnecting in **Services**. Disconnecting leaves any remaining objects in your bucket. Remove them separately after checking your backups.

Moves cover managed app files across the installation. Native product keys and workflow checkpoints stay on local disk. Never treat a rollback copy as a backup.

## Try it locally

Run `pnpm dev`, [enroll the owner](identity.md), sign in to Alpha and open `/?uploads` on Alpha. Choose a file and start the upload. Pause, reload, select the same file and resume. This is a test surface. The reusable client is `@envoyos/client/Uploads`. When a saved reservation is gone or has ended, the client forgets it and starts a new one.

SeaweedFS keeps the local bucket in a Docker volume. The local locations `primary` and `archive` use different prefixes in that bucket. Neither is a backup. The HTTPS storage host accepts signed requests from the configured origins. A plain visit returns 403.

## Choose a provider

Set `STORAGE_PROVIDER` for a single live location named `primary`. The existing mounted `STORAGE_FILE` supports multiple locations. Choose one configuration method. Keep the same location IDs and prefixes through a restore.

- `local` uses the development SeaweedFS service and requires `S3_SECRET`. Omitting the selector preserves automatic local setup when that secret exists.
- `s3`, `r2` and `minio` require `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY`. Inject the credentials from the deployment secret store.
- Set `STORAGE_ENDPOINT` to the browser-accessible HTTPS origin without a path or trailing slash. S3 defaults to its regional AWS endpoint. MinIO and R2 require an explicit endpoint. Set `STORAGE_REGION` for S3 or MinIO if it differs from `us-east-1`. R2 uses `auto`.

The first live location also holds application objects such as Studio media under `products/studio/`. Configure the [independent object archive](../operations/recovery.md) only for recovery jobs.

## Installed applications

Use `@envoyos/runtime/Storage` from an authenticated backend. Declare a resource kind and request only the grants your app uses. The host derives the namespace from the installation and the collection from that kind. The caller must be the owner.

- `storage.objects.configure` sets the accepted media types, aggregate byte limit and retention in milliseconds for an empty collection. Zero retention disables automatic expiry. Moving a file into a collection checks the same media types and byte limit and applies its retention.
- `storage.objects.reserve`, `storage.objects.write` and `storage.objects.publish` allow `upload(kind, { key, name, mediaType, body })` up to 1 MiB. Use `uploadStream(kind, reservation, source, consent)` for larger files. Supply an Effect stream of byte arrays and a reservation with the key, name, media type, byte count and SHA-256 hex digest. The runtime buffers one 5 MiB part at a time and limits each signed PUT to two minutes. Set consent only after the user agrees to remote scanning. Replay the full stream with the same key and digest after interruption or an expired PUT. The runtime skips received parts. For manual transfers use `reserve`, `sign` and `publish`. Use `abort(kind, transfer.id)` to release an abandoned reservation. A local integrity mismatch aborts the upload. Use a fresh key after rejection. Set `previousId` to publish a new version.
- `storage.objects.read` covers `capacity`, `read`, `download` and `readPart`. The `download(kind, id)` result contains a signed URL, byte count and SHA-256 digest. The URL stays valid for up to five minutes even after revocation. Never log or persist it. For fresh authorization on every chunk use `readPart`. Fetch larger files one MiB at a time and verify the full SHA-256 digest before use. `storage.objects.delete` retires a version and its generated outputs.
- `storage.objects.share` covers `share` and `revoke`. The default is preview only. Add `download` explicitly to allow downloads. Put the returned token in the Share URL fragment. Restrict actions, set an expiry and optionally limit redemptions. Choose a named guest or a link with an optional passphrase.
- `storage.processing.run` and read access allow `@envoyos/runtime/Processing.run(kind, { id, kind: "scan", consent: false })`. Metadata and scans return receipts. Thumbnail, PDF, OCR and derivative jobs also require all three upload grants and return an output object ID. Retry the same request after an outage. Only set consent after permission to send bytes off host, including managed scanning at publication.

Console shows used and reserved quota separately from retired physical bytes awaiting cleanup. Uploads lists pending transfers and recent processing attempts. For storage commands use the installation UUID as `--app`.

## Built-in application API

Start with Scalar at `/docs` on the API host. Use `/<app>/storage` on that host or `/api/storage` on an app with the proxy enabled. Send credentials and the app session's `X-CSRF` proof on browser writes. Only the owner can manage objects. A guest demo session grants no library access.

1. POST `/uploads` with a unique retry `key`, `name`, `mediaType`, `bytes` and lowercase hex `sha256`. Keep the same key and metadata for a retry. A retry after completion returns the completed attempt. After an upload fails, expires or is aborted, the same key starts a new attempt. The response includes an attempt ID and the future object ID.
2. POST `/uploads/:id/sign` with a one-based `number`. PUT that exact slice to the returned URL without cookies. Use 5 MiB parts except the last. A single part uses one ordinary PUT. The limit is 10,000 parts.
3. GET `/uploads/:id` for provider-confirmed parts. The browser stores an opaque attempt ID under a caller-supplied slot. Use a distinct slot per account, target and pending transfer. Reselection checks the whole file. Interrupt the Effect fiber to pause. Use `abortUpload` to discard.
4. POST `/uploads/:id/complete` with `{}`. The server copies staging bytes to an immutable key and streams the copy through SHA-256. Only a matching copy can become visible. Retry completion after an uncertain response. POST `/uploads/:id/abort` to release a pending reservation.
5. GET `/objects`, `/objects/:id/versions` or `/objects/:id/derivatives`. Use `previousId` when uploading a new version. For a generated asset, set `sourceId` and `variant` instead. The server reserves variants beginning with `auto-` for [automatic processing](processing.md).
6. GET `/objects/:id/content` for a stream. A single byte range returns 206, or 416 when it is outside the file. Other range headers, such as several ranges, are ignored and return the whole file. Use `?download=1` for an attachment. Only selected raster, audio, video and plain text types render inline. POST `/objects/:id/download` for an owner-only direct URL. Anyone holding that URL can use it for up to five minutes. Never log signed URLs.
7. POST `/objects/:id/delete` with `{}` to hide an object. Its bytes are freed once no live file uses them and the owner's `files` retention window has passed. See [reclaim storage](#reclaim-storage). GET `/usage` for stored and reserved logical bytes, physical and reclaimable blob bytes, quota and locations. These figures exclude staging and retained migration copies.

`STORAGE_QUOTA_BYTES` sets the limit of every app and owner quota the owner has not resized. It defaults to 10 GiB. Changing it applies to those quotas at once. A quota resized in Console keeps its own limit. `STORAGE_UPLOAD_TTL_MS` and `STORAGE_TEMPORARY_TTL_MS` default to 86400000 each. Set `temporary: true` to expire an object after publication. Expired objects become unreadable before physical cleanup. An upload reservation stops counting against the quota, a collection or a drop at its deadline. An expired temporary object stops counting at its expiry.

## Share a resource

Use [share-create](identity.md) at `/auth` on Home. Choose a guest, an unlisted link or an explicitly confirmed public grant. Public files require separate [search listing consent](workspace.md#find-records). The bucket stays private. Redeem on the share host. The viewer uses a 15-minute session. Revocation blocks the next request, including a new range. It cannot recall a download or interrupt a response already in progress.

- For `resourceType: "file"`, use the object ID and grant preview, download or both. A link stays pinned to that version by default. Set `live: true` to follow replacements. Deleting the latest version blocks access. Live links cannot be publicly indexed. A preview delivers bytes that a recipient can save.
- For `collection`, choose a UUID and assign it through `collectionId` during upload or POST `/objects/:id/collection`. Set it to null to remove the file. A collection grant follows current membership, including later additions.
- For `drop`, use a fresh UUID and only the upload action. Set `maxFiles` and `maxBytes`. Defaults are 10 files and 1 GiB total per grant. Pending and completed files count. Each uploader needs the same browser cookie to resume. The drop grants no listing or read access. Completion checks the grant again.

## Operate storage

Run the commands against the intended stack. For local development use the server container with its existing environment. Replace the example container name with the name from `docker ps`.

```sh
docker exec <server-container> node apps/server/bundle/Storage.js reconcile --app alpha
```

With the runtime database and provider settings exported, the equivalent workspace commands are below. Migration and rollback write only with `--apply`.

```sh
pnpm storage reconcile --app alpha
pnpm storage migrate --app alpha --to archive --older-than-days 30
pnpm storage history --app alpha
pnpm storage rollback --move <move-id>
```

Reconciliation is a read-only report. It counts uploads still to expire or clean up, expired temporary files, moves past their rollback window, live files whose bytes are missing or the wrong size, generated keys no row references and abandoned multipart uploads. Inspect `missingIds` and `wrongSize` first. Nothing restores a missing file. The [reclaim targets](#reclaim-storage) do the cleanup the report counts.

Rerun the migration command after interruption. It resumes a recorded move and verifies the destination before switching the pointer. History lists move IDs. Rollback verifies the retained source and switches the pointer back. Keep both locations configured through the seven-day retention window and reconciliation. Finish one move per blob before starting another. A new migration of a rolled-back blob closes the earlier move and makes a fresh copy. A failed migration names the blob it stopped at.

## Reclaim storage

The hourly [retention pass](database.md#retention) frees storage. Each target that calls the provider selects its rows in one short transaction, calls the provider with no transaction open and marks the rows in a second transaction that checks them again. Each provider batch removes at most 100 objects.

| Target                    | Window              | What it does                                                                                                      |
| ------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `storage.expireTemporary` | At expiry           | Deletes temporary files past their expiry. Their blobs then wait for `storage.reclaimBlobs`.                      |
| `storage.expireUploads`   | At expiry           | Expires pending uploads past their deadline and finishes cleanup of ended uploads. Aborts the multipart upload.   |
| `storage.reclaimBlobs`    | `files`             | Removes the bytes of blobs deleted longer ago than the window and records `reclaimed_at`.                         |
| `storage.purgeRows`       | `files` plus 7 days | Deletes file rows whose bytes were freed, unless a live derivative still names them, then unreferenced blob rows. |
| `storage.releaseNative`   | 1 hour              | Releases native reservations still pending after the write timeout, removes their objects and frees the quota.    |
| `storage.sweepOrphans`    | Weekly              | Lists every location and removes generated keys no row references and aborts abandoned multipart uploads.         |
| `storage.checkUsage`      | Every pass          | Recounts ten quota counters at random and repairs any drift.                                                      |

The owner sets `files` on the Retention page as "Deleted files": 1 to 90 days, 7 by default. A deleted file's bytes stay in the bucket for that long. Its catalogue row stays 7 days more.

Freeing a deleted file's bytes cannot break a restore. A recovery point restores files from its own archive, not from the primary location. A file deleted before the next checkpoint was never in a recovery point, and a file in an earlier point was archived at that checkpoint. While a checkpoint holds a live pin in `storage.recovery_pins`, `storage.reclaimBlobs` and `storage.sweepOrphans` remove nothing. A blob whose key a pending upload or an open move still names waits.

`storage.sweepOrphans` is the safety net for leaks the database never recorded. It runs in the pass that falls on Thursday between 00:00 and 01:00 UTC and does nothing in other passes. It first closes moves whose rollback window ended. It removes only generated keys, `<app>/objects/<uuid>` and `<app>/staging/<uuid>`, last written over a day ago, that no blob, pending upload or open move names. A deleted blob counts until `storage.reclaimBlobs` frees it.

`pnpm retention run --dry-run` skips the targets that call the provider, because a removal cannot roll back.

### Abort incomplete multipart uploads in the bucket

Add a lifecycle rule to each primary bucket that aborts incomplete multipart uploads 7 days after they start. It catches uploads the database never recorded, such as one started by a request that failed before its reservation committed. Do not add an expiry rule for objects. In the R2 dashboard, add an object lifecycle rule for the whole bucket that aborts incomplete multipart uploads after 7 days. Through the S3 API, the rule is:

```json
{
  "Rules": [{
    "ID": "abort-incomplete-multipart",
    "Status": "Enabled",
    "Filter": {},
    "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 }
  }]
}
```

Never add a lifecycle rule to the recovery bucket.

## Configure R2

Use a dedicated private bucket with bucket-scoped credentials. Keep backup credentials separate. Set `STORAGE_FILE` to a mounted file containing a JSON array. Each entry needs a stable `id`, `endpoint` (the HTTPS R2 S3 origin without a trailing slash), `bucket`, `region` set to `auto`, `forcePathStyle` set to true, `accessKeyId` and `secretAccessKey`. The first location receives new uploads. Never repoint an existing ID to a different bucket.

Use the [CORS example](../../infrastructure/storage/r2-dashboard.cors.example.json) with the exact deployed app and share origins. Follow Cloudflare's [CORS](https://developers.cloudflare.com/r2/buckets/cors/) and [presigned URL](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) documentation. Keep the S3 endpoint separate from trusted application origins.

For the [Linux host](../operations/host.md), encrypt the file as binary input to SOPS with the host and recovery recipients. Install it as `/etc/envoyos/storage.sops.json`. Host startup decrypts it into `/run/envoyos/storage`. Add `infrastructure/storage/remote.yaml` after the base and runtime Compose files to mount it and give the server outbound network access. A standalone server can use an absolute, private, writable `STORAGE_DIRECTORY` for local files.

Before launch, use an authorized disposable R2 bucket to repeat the local upload, resume, digest, range, denial, expiry, migration and cleanup checks. Offline signing and SeaweedFS tests do not establish live R2 compatibility.

## Storage accounting

Database triggers keep each quota's stored bytes as a counter, `storage.quotas.stored_bytes`, on every path that writes files or native objects, restore included. It counts files not deleted and native objects whose write finished. A quota check reads the counter, subtracts temporary files already past their expiry and adds pending reservations, so it costs the same at any number of files. Each retention pass recounts ten quotas at random as `storage.checkUsage`, repairs any difference and sets `platform_storage_quota_drift_bytes` to the total difference it found. A nonzero value means a write path bypassed the triggers.

Console shows used and reserved bytes by app and uploader. The owner pays for native files, generated outputs and files without a transfer record. Anonymous drop principals receive temporary labels in this view. A full collection or app quota blocks new reservations. Existing reservations can still resume. Handle `StorageFailure` from `@envoyos/sdk/Storage` by reason. For `QuotaExceeded`, free space before requesting more. For `Expired`, request a fresh signature or restart an expired reservation with a new key. For `Unavailable`, retain the existing key and resume later.
