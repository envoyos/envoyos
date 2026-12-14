# Object storage

Applications store files by object and version ID. The platform tracks capacity, upload progress and publication separately so an incomplete upload cannot become a downloadable version.

A recovery bucket alone cannot accept uploads. Configure a primary object store before reserving capacity.

## Exercise a resumable upload

1. Run `pnpm dev` from the repository root and sign in to the Alpha fixture. Open `/?uploads` on its origin.
2. Start a large upload, pause it and reload the page. Select the same file to resume.
3. Wait for publication, then download the resulting version and compare its SHA-256 digest with the original.

## Where to make changes

[Reservation.ts](src/uploads/Reservation.ts) reserves upload capacity. [Publication.ts](src/uploads/Publication.ts) publishes confirmed uploads. [Objects.ts](src/Objects.ts) tracks versions and metadata while [Downloads.ts](src/Downloads.ts) checks access and byte ranges.

Keep bucket access in [provider](src/provider). Review [maintenance](src/maintenance) before changing temporary key lifetimes or deletion rules.

## Check the result

If a completed transfer has no published version, check the reservation and confirmation state before uploading again. The local SeaweedFS prefixes share a bucket. Use a separate [recovery target](../recovery/README.md) to test data loss.

See [object storage](../../docs/platform/storage.md) and the [behavior checks](../../apps/server/test/database/Uploads.test.ts).
