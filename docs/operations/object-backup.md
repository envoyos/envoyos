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

The writer uploads missing blobs under `recovery/content/<blob-id>/<sha256>`. It streams and checks every destination copy, including previously uploaded blobs. Retries resume at blob boundaries. An interrupted multipart upload restarts from the beginning of that blob. Plan for verification read traffic.

The writer encrypts the JSON inventory with `age` for `RECOVERY_RECIPIENT`. It publishes the ciphertext under `recovery/inventories/<digest>` only after verifying the full set. The digest covers the encrypted bytes. The bulk file copies rely on the bucket's encryption policy. The inventory limit is 32 MiB of ciphertext. A larger inventory fails the checkpoint and requires splitting the catalogue in a future format.

Retain shared blobs for as long as **any** retained inventory references them. An age-only expiry rule on the content prefix can delete a file still referenced by this morning's backup. Keep the previous verified point until a replacement passes inspection.

## Inspect the owner export

Download the encrypted inventory using the digest from a verified recovery point. Check its SHA-256 before decryption. On the isolated machine, write the export to a private encrypted filesystem.

```sh
umask 077
age --decrypt --identity "$RECOVERY_IDENTITY_FILE" --output inventory.json inventory.age
```

The `files` list includes each version, collection, owner, app, media type, byte count, checksum and deletion time. Paths are arrays of display labels. Never use them as trusted filesystem paths. `records` contains notification rules and current agent instructions. Credentials, in-progress uploads and cache contents stay out of this export.

The file count includes all committed versions still present, including published temporary files and derivatives until deletion. Bytes count each live physical blob once. Deleted versions leave markers. Use an earlier checkpoint to recover deleted content.

## Restore

The recovery bucket stays outside the live migration and cleanup locations. A restore keeps pending upload reservations and their original deadlines. Clients must resend all parts because the replacement buckets have no staged uploads.

Follow the [recovery runbook](recovery.md) in isolation. The restore process verifies the signed point, decrypts the inventory and compares the full file catalogue with PostgreSQL. It verifies the archive first, copies missing files to the configured replacement locations and checks each restored digest. Existing bytes with a different checksum stop recovery. Keep the site sealed until the discrepancy is resolved. Restrict missing IDs and decrypted names to the operator.
