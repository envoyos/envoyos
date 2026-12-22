/**
 * Read only validated host pointers and installation summaries.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { Link } from "@envoyos/protocol/Agent"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, FileSystem, Schema } from "effect"

import { Deployment } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { HostStateInvalid } from "./HostError.ts"

/**
 * The operator's summary row for one application.
 * @internal
 */
export const summary = Schema.Struct({
  id: Deployment.fields.id,
  slug: Deployment.fields.slug,
  status: Schema.String,
  grants: Schema.optionalKey(Schema.Array(Schema.String)),
  healthy: Schema.Boolean,
  pending: Schema.optionalKey(Schema.Boolean),
  restoring: Schema.optionalKey(Schema.NullOr(Schema.String.check(Schema.isUUID()))),
  restoreGeneration: Schema.optionalKey(Schema.Int),
  cleanupPending: Schema.optionalKey(Schema.Boolean),
  work: Schema.optionalKey(Schema.Struct({ busy: Schema.Boolean, wakeAt: Schema.NullOr(Schema.Int) })),
  digest: fingerprint,
  revision: Schema.Int,
  version: Schema.String,
  image: Schema.String,
  origin: Schema.String
})

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot update " + file + " in the installation directory.", file })

const decodeFile = <S extends Schema.Top>(schema: S, file: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    return yield* Schema.decodeUnknownEffect(schema)(yield* fs.readFileString(file))
  }).pipe(Effect.mapError(() => unreadable(file)))

const present = (file: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    return yield* fs.exists(file)
  }).pipe(Effect.mapError(() => unreadable(file)))

/**
 * The deployment and directory a revision pointer names, if any.
 * @internal
 */
export const active = Effect.fnUntraced(function*(path: string, pointer = "active") {
  if (!(yield* present(path + "/" + pointer))) return

  const digest = yield* decodeFile(fingerprint, path + "/" + pointer)
  const dir = path + "/" + digest
  const app = yield* decodeFile(Schema.fromJsonString(Deployment), dir + "/deployment.json")
  return { app, dir }
})

/**
 * A reviewed deployment plan with its resource requests.
 * @internal
 */
export const plan = Schema.Struct({
  deployment: Deployment,
  connections: Schema.Int,
  cpu: Schema.Finite,
  memoryMiB: Schema.Int,
  project: Schema.String,
  revision: Schema.Int,
  digest: fingerprint,
  hash: fingerprint,
  grants: Schema.Array(Schema.String),
  links: Schema.Array(Link),
  confirm: Schema.Array(Uuid),
  publisher: fingerprint
})

/**
 * The state directory of a project's applications.
 * @internal
 */
export const root = (host: OperatorHost) => "state/applications/" + host.project

// An interrupted final response may leave an already active revision under the candidate pointer.
/**
 * Finish an interrupted activation left under the candidate pointer.
 * @internal
 */
export const recover = Effect.fnUntraced(function*(host: OperatorHost, row: typeof summary.Type) {
  const fs = yield* FileSystem.FileSystem
  const path = root(host) + "/" + row.id
  if (!(yield* present(path + "/candidate"))) return false

  const hash = yield* decodeFile(fingerprint, path + "/candidate")
  const approved = yield* decodeFile(Schema.fromJsonString(plan), root(host) + "/plans/" + hash)
  if (
    row.revision !== approved.revision + 1 || row.status !== "active" || row.digest !== approved.digest ||
    row.origin !== approved.deployment.origin
  ) return false
  yield* fs.remove(path + "/pending", { force: true }).pipe(Effect.mapError(() => unwritable(path + "/pending")))
  yield* fs.rename(path + "/candidate", path + "/active").pipe(Effect.mapError(() => unwritable(path + "/active")))
  return true
})
