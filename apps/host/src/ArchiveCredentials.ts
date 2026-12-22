/**
 * Open only the storage credentials sealed for the backup process.
 * @stability unstable
 * @since 0.0.1
 */
import { unseal } from "@envoyos/applications/Envelope"
import { ProviderFile } from "@envoyos/protocol/HostProviders"
import { Console, Effect, FileSystem, Schema } from "effect"

import { HostPrecondition, HostStateInvalid, RecoveryRefused } from "./HostError.ts"

const settings = "/providers/settings.json"

/**
 * Open the sealed backup settings of the matching recovery kit.
 * @internal
 */
export const credentials = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  // Every read or decode failure has one cause the owner can act on: the kit does not match these settings.
  const sealed = new RecoveryRefused({
    message: "Cannot open backup settings. Verify the matching recovery kit.",
    reason: "Mismatch"
  })
  if (!(yield* fs.exists(settings).pipe(Effect.mapError(() => sealed)))) return yield* Console.log("{}")

  const file = yield* fs.readFileString(settings).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))),
    Effect.mapError(() => sealed)
  )
  const envelope = file.archiveEnvelope
  if (!envelope) {
    if (file.status.archive || file.status.files) {
      return yield* new HostPrecondition({
        message: "Backup storage settings are not sealed for the backup job.",
        next: "Re-save storage settings in Console before the next backup."
      })
    }
    return yield* Console.log("{}")
  }

  const values = yield* fs.readFileString("/keys/backup/archive_key").pipe(
    Effect.flatMap((key) => Effect.try(() => unseal(key, envelope))),
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
      revision: Schema.Int,
      fields: Schema.Record(Schema.String, Schema.String)
    })))),
    Effect.mapError(() => sealed)
  )
  if (values.revision !== file.status.revision) {
    return yield* new HostStateInvalid({ message: "Backup settings changed. Retry the backup.", file: settings })
  }

  // The caller reads this through a private pipe. No credentials enter the reports volume.
  yield* Console.log(JSON.stringify(values.fields))
})
