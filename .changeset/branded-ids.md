---
"@envoyos/sdk": minor
"@envoyos/runtime": patch
---

Brand installation IDs. `bootstrapSchema`, `Installation.Exchange`, `Jobs.Command`, `Resource.Reference` and `Sharing.DocumentDescriptor` now decode `installation` as `Identifiers.InstallationId`, so passing a run ID or a plain string where an installation ID is expected no longer compiles. Decode the value, or build one with `InstallationId.make(value)`, which validates it. The app bootstrap `installation` is always an installation ID; Home and Console read the platform `origin` instead.

Brand run, object and binding IDs too. The run `id` in each `Jobs.Command` operation is an `Identifiers.RunId`. `Storage.Transfer.objectId`, `Storage.Upload.previousId`, `Storage.Upload.sourceId` and the `files` of `Jobs.RestoreWork` are `Identifiers.ObjectId`. `Connections.Invocation.binding` is an `Identifiers.BindingId`.
