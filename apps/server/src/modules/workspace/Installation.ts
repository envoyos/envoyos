/**
 * The host consumes a single file. No shell or container runtime is available to the API.
 * @stability unstable
 * @since 0.0.1
 */
import { type releaseAction, releaseStatus } from "@envoyos/protocol/Installation"
import { Config, Effect, FileSystem, Option, Redacted, Schema } from "effect"
import { createHmac } from "node:crypto"
import { join } from "node:path"

/** @internal */
export class InstallationConflict extends Schema.TaggedError<InstallationConflict>()("InstallationConflict", {}) {}

const readStatus = Schema.decodeUnknownEffect(Schema.fromJsonString(releaseStatus))
const current = Effect.gen(function*() {
  const directory = yield* Config.option(Config.NonEmptyString("OS_CONTROL_DIR"))
  if (Option.isNone(directory)) return null

  const fs = yield* FileSystem.FileSystem
  const path = join(directory.value, "status.json")
  if (!(yield* fs.exists(path))) return null

  const status = yield* readStatus(yield* fs.readFileString(path))
  const request = join(directory.value, "request.json")
  const pending = Boolean(status.progress) || (yield* fs.exists(request))

  return { directory: directory.value, request, status: { ...status, pending } }
})

/** @internal */
export const installationStatus = current.pipe(Effect.map((control) => control?.status ?? null))

/** @internal */
export const requestInstallationChange = Effect.fnUntraced(function*(payload: typeof releaseAction.Type) {
  const control = yield* current
  if (!control || control.status.pending) return yield* new InstallationConflict()

  const { status, directory, request } = control
  if (payload.action === "apply" || payload.action === "schedule") {
    if (status.scheduled || payload.version !== status.available || payload.approval !== status.approval) {
      return yield* new InstallationConflict()
    }
  }
  if (payload.action === "rollback") {
    const prior = status.rollback

    if (
      status.scheduled || !prior?.compatible || payload.version !== prior.version || payload.approval !== prior.approval
    ) {
      return yield* new InstallationConflict()
    }
  }
  if (payload.action === "cancel" && payload.version !== status.scheduled?.version) {
    return yield* new InstallationConflict()
  }

  const fs = yield* FileSystem.FileSystem
  const file = yield* Config.NonEmptyString("CONTROL_KEY_FILE")
  const key = Redacted.make(Buffer.from((yield* fs.readFileString(file)).trim(), "hex"))

  // Other local accounts can write to the control directory. The MAC proves the request came from the server.
  const body = JSON.stringify(payload)
  const mac = createHmac("sha256", Redacted.value(key)).update(body).digest("base64url")

  // Link a complete file so a simultaneous host read never sees partial JSON or a replaced request.
  const temporary = yield* fs.makeTempFileScoped({ directory, prefix: ".request-" })
  yield* fs.writeFileString(temporary, JSON.stringify({ payload: body, mac }))
  yield* fs.chmod(temporary, 0o644)
  yield* fs.link(temporary, request).pipe(
    Effect.mapError((error) => error.reason._tag === "AlreadyExists" ? new InstallationConflict() : error)
  )

  return { ...status, pending: true }
}, Effect.scoped)
