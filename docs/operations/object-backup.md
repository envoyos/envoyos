# Restore files at a database checkpoint

Choose the signed checkpoint that covers both PostgreSQL and the file inventory. Use its exact timestamp, including microseconds. Restoring the database to a later point can leave references to missing files.

Use the [host recovery procedure](recovery.md) for the complete restore order.

## Separate the buckets

Use a private S3-compatible bucket in an independent account. Enable encryption at rest, versioning and retention protection before the first copy. Confirm the provider prevents routine credentials from deleting protected versions. Keep the decryption identity and the retention administrator credentials outside the VPS.

Use the [storage location format](../platform/storage.md) in a separate `STORAGE_FILE` for each job.

| Process     | Locations and minimum access                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application | Application buckets only. Never mount backup credentials here.                                                                                                          |
| Capture     | Read the original locations. Add a location named `recovery` with read, upload, multipart completion and abort access to the archive. Deny object and version deletion. |
| Verify      | Read the `recovery` location only.                                                                                                                                      |
| Restore     | Read `recovery`. Grant read and write on empty replacement buckets under the original location IDs in the isolated restore profile.                                     |

Allow enough prefix listing access for a missing key to return HTTP 404. A permission denial stops the job. The provider rejects a recovery location sharing the same endpoint and bucket with another configured location. Confirm independence separately if endpoints use aliases. Keep network and account checks in the recovery rehearsal.

## Capture and verify

Run the joint backup at least daily. The backup role takes short share locks on the file catalogue, notification rules and instruction library. It records the UTC boundary, pins storage against reclamation, then releases the locks before transferring bytes. A job times out after ten hours. If it crashes, the pin expires after twelve hours.

The writer uploads blobs under `recovery/content/<blob-id>/<sha256>` and Tide products under `recovery/product-content/<sha256>`, four at a time. It hashes each copy while streaming it and compares the digest with the catalogue. The `recovery.archived` ledger in PostgreSQL records each key once it holds the expected bytes. The next capture skips recorded keys without a request to the archive, so a run with no new files reads no file bytes. Products are hashed again only when their ETag or size changes (`recovery.product_digests`). Retries resume at blob boundaries. An interrupted multipart upload restarts from the beginning of that blob.

Each capture then spot checks the archive. It reads back the least recently checked objects until it has read the larger of 1% of all archived bytes and 256 MiB. An archive under 256 MiB is read in full on every capture. A missing or changed object is copied again from the original location in the same run. If the original is gone too, the checkpoint fails with `Integrity`. Run `pnpm backup verify` for a full read of every object in a point.

The writer splits the catalogue into segments of 10,000 files. It encrypts each segment with `age` for `RECOVERY_RECIPIENT` and stores it under `recovery/inventory-segments/<digest>`. A header lists the segment digests in order, with the products and records. The header is published last, under `recovery/inventories/<digest>`. Each digest covers the encrypted bytes, and the signed recovery point names the header digest, so the header authenticates every segment. A segment over 16 MiB fails the checkpoint with `TooLarge`. That needs file rows of about 1.6 KiB on average. The header limit is 32 MiB. The bulk file copies rely on the bucket's encryption policy.

Never add an expiry or lifecycle rule that deletes objects in the recovery bucket. The ledger is only true while the archive keeps every key it recorded. The spot check finds a deleted key eventually, but a restore needs it immediately. Shared blobs stay referenced by every retained inventory. Keep the previous verified point until a replacement passes inspection.

## Inspect the owner export

Download the encrypted header using the digest from a verified recovery point, then each segment it lists. Check each SHA-256 before decryption. On the isolated machine, write the export to a private encrypted filesystem.

```sh
umask 077
age --decrypt --identity "$RECOVERY_IDENTITY_FILE" --output inventory.json inventory.age
age --decrypt --identity "$RECOVERY_IDENTITY_FILE" --output segment-1.json segment-1.age
```

The segments' `files` lists, in order, include each version, collection, owner, app, media type, byte count, checksum and deletion time. Paths are arrays of display labels. Never use them as trusted filesystem paths. The header's `records` contains notification rules and current agent instructions. Credentials, in-progress uploads and cache contents stay out of this export.

The file count includes all committed versions still present, including published temporary files and derivatives until deletion. Bytes count each live physical blob once. Deleted versions leave markers. Use an earlier checkpoint to recover deleted content.

## Restore

The recovery bucket stays outside the live migration and cleanup locations. A restore keeps pending upload reservations and their original deadlines. Clients must resend all parts because the replacement buckets have no staged uploads.

Follow the [recovery runbook](recovery.md) in isolation. The restore process verifies the signed point, decrypts the inventory and compares the file catalogue with PostgreSQL one segment at a time. It copies missing files from the archive to the configured replacement locations, hashing each copy as it streams, so each archived object is read once. An existing destination file is read once and must match. Existing bytes with a different checksum stop recovery. Keep the site sealed until the discrepancy is resolved. Restrict missing IDs and decrypted names to the operator.
