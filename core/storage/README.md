# @envoyos/storage

Core's file service. It covers resumable uploads under a quota, verified publication with content reuse, versions and derivatives, byte-range downloads, one-use handoffs between apps, app-owned native objects under the same quota, the local-disk and S3 providers, and the maintenance tasks that reclaim, move and verify bytes.

An upload becomes a downloadable version only after publication verifies it. Capacity, upload progress and publication are tracked separately.

## Modules

Uploads, in [uploads/](src/uploads):

- [Uploads.ts](src/uploads/Uploads.ts): `start`, `status`, `sign`, `complete` and `abort` for authorized callers.
- [Reservation.ts](src/uploads/Reservation.ts) reserves quota once per matching request. [Quota.ts](src/uploads/Quota.ts) locks the quota row so concurrent reservations, collections and publication agree. Both use [@envoyos/limits](../limits/README.md).
- [Publication.ts](src/uploads/Publication.ts) publishes a verified upload and reuses an existing blob with the same content.
- [Native.ts](src/uploads/Native.ts) charges and releases app-owned objects against the same limit. [Collections.ts](src/uploads/Collections.ts) admits collections under the same lock.
- [Schema.ts](src/uploads/Schema.ts): the `storage` PostgreSQL schema (quotas, blobs, objects, uploads, native objects, collections, processing jobs and handoffs).

Files:

- [Objects.ts](src/Objects.ts): live metadata, version chains, listings, statistics and owner changes.
- [Downloads.ts](src/Downloads.ts): `download` checks current access. `byteRange` honors one `bytes=first-last`, `bytes=first-` or `bytes=-suffix` range and sends the whole file for any other form. A version's SHA-256 is its `ETag`.
- [Handoffs.ts](src/Handoffs.ts): a one-use token, valid for 10 minutes, that moves one object version to another app of the same owner. The recipient adopts it as a new object on its own blob, because blobs and keys belong to one app.
- [ContentDisposition.ts](src/ContentDisposition.ts) and [Contract.ts](src/Contract.ts): safe download headers, access scopes and storage errors.

Providers, in [provider/](src/provider): [StorageProvider.ts](src/provider/StorageProvider.ts) is the service every bucket call goes through. [LocalFiles.ts](src/provider/LocalFiles.ts) stores files on disk with signed transfers. [Locations.ts](src/provider/Locations.ts) builds the S3 clients. [StorageConfig.ts](src/StorageConfig.ts) reads the locations: `STORAGE_FILE` lists them, or `STORAGE_PROVIDER` (`local`, `r2`, `s3` or `minio`) selects one, or `S3_SECRET` uses the bundled SeaweedFS. `STORAGE_DIRECTORY` sets the local-disk root. A recovery bucket alone cannot accept uploads.

Maintenance, in [maintenance/](src/maintenance): [Reclaim.ts](src/maintenance/Reclaim.ts) holds the retention targets that free bytes. A target that calls the provider selects in one short transaction, calls the provider with no transaction open and marks rows in a second transaction. [Migration.ts](src/maintenance/Migration.ts) and [Placement.ts](src/maintenance/Placement.ts) move objects between locations. [Verification.ts](src/maintenance/Verification.ts) and [Reconciliation.ts](src/maintenance/Reconciliation.ts) compare rows with stored objects.

## Operator commands

```sh
pnpm storage verify [--app APP]
pnpm storage history --app APP
pnpm storage reconcile --app APP
pnpm storage migrate --app APP --to LOCATION [--older-than-days DAYS] [--apply]
pnpm storage rollback --move MOVE_ID [--apply]
```

`migrate` and `rollback` only report what they would do until you pass `--apply`. Every command needs the server's database and storage settings in the environment.

## Tests

```sh
pnpm vitest run core/storage apps/server/test/unit/StorageProvider.test.ts apps/server/test/unit/ContentDisposition.test.ts
pnpm test:database apps/server/test/database/Uploads.test.ts apps/server/test/database/StorageHandoff.test.ts apps/server/test/database/LocalStorage.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker. `InstalledStorage*.test.ts` cover the installed-app operations.

## Used by

The [server storage module](../../apps/server/src/modules/storage) serves the HTTP routes and installed operations. [@envoyos/workflows](../workflows/README.md), [@envoyos/recovery](../recovery/README.md), [@envoyos/operations](../operations/README.md), `apps/host` (archive inventory) and the `scripts` CLI also import it.
