/**
 * Open only the storage credentials sealed for the backup process.
 * @stability unstable
 * @since 0.0.1
 */
import { unseal } from "@envoyos/applications/Envelope"
import { ProviderFile } from "@envoyos/protocol/HostProviders"
import { Console, Effect, FileSystem, Schema } from "effect"

const settings = "/providers/settings.json"

/** @internal */
export const credentials = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(settings))) return yield* Console.log("{}")

  const file = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))(
    yield* fs.readFileString(settings)
  )
  const envelope = file.archiveEnvelope
  if (!envelope) {
    if (file.status.archive || file.status.files) return yield* Effect.fail("Re-save storage settings before backup.")
    return yield* Console.log("{}")
  }

  const key = yield* fs.readFileString("/keys/backup/archive_key")
  const text = yield* Effect.try(() => unseal(key, envelope))
  const values = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
    revision: Schema.Int,
    fields: Schema.Record(Schema.String, Schema.String)
  })))(text)
  if (values.revision !== file.status.revision) return yield* Effect.fail("Backup settings changed.")

  // The caller reads this through a private pipe. No credentials enter the reports volume.
  yield* Console.log(JSON.stringify(values.fields))
}).pipe(Effect.mapError(() => "Cannot open backup settings. Verify the matching recovery kit."))
