---
"@envoyos/sdk": minor
"@envoyos/runtime": patch
---

Brand installation IDs. `bootstrapSchema`, `Installation.Exchange`, `Jobs.Command`, `Resource.Reference` and `Sharing.DocumentDescriptor` now decode `installation` as `Identifiers.InstallationId`, so passing a run ID or a plain string where an installation ID is expected no longer compiles. Decode the value, or build one with `InstallationId.make(value)`, which validates it. The app bootstrap `installation` is always an installation ID; Home and Console read the platform `origin` instead.

Brand run IDs. Worker leases and acknowledgements in `Jobs` now carry `Identifiers.RunId`. Brand object IDs. `Storage.Transfer.objectId`, `Upload.previousId`, `Upload.sourceId` and the restore work `files` now carry `Identifiers.ObjectId`. Brand share IDs. `Sharing.Link.id` carries `Identifiers.ShareId`.
