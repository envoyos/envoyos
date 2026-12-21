/**
 * Read only validated host pointers and installation summaries.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { Effect, FileSystem, Schema } from "effect"
import { Deployment } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"

/** @internal */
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

/** @internal */
export const active = Effect.fnUntraced(function*(path: string, pointer = "active") {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path + "/" + pointer))) return
  const digest = yield* Schema.decodeUnknownEffect(fingerprint)(yield* fs.readFileString(path + "/" + pointer))
  const dir = path + "/" + digest
  const app = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Deployment))(
    yield* fs.readFileString(dir + "/deployment.json")
  )
  return { app, dir }
})

/** @internal */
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
  publisher: fingerprint
})

/** @internal */
export const root = (host: OperatorHost) => "state/applications/" + host.project

// An interrupted final response may leave an already active revision under the candidate pointer.
/** @internal */
export const recover = Effect.fnUntraced(function*(host: OperatorHost, row: typeof summary.Type) {
  const fs = yield* FileSystem.FileSystem
  const path = root(host) + "/" + row.id
  if (!(yield* fs.exists(path + "/candidate"))) return false
  const hash = yield* Schema.decodeUnknownEffect(fingerprint)(yield* fs.readFileString(path + "/candidate"))
  const approved = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(plan))(
    yield* fs.readFileString(root(host) + "/plans/" + hash)
  )
  if (
    row.revision !== approved.revision + 1 || row.status !== "active" || row.digest !== approved.digest ||
    row.origin !== approved.deployment.origin
  ) return false
  yield* fs.remove(path + "/pending", { force: true })
  yield* fs.rename(path + "/candidate", path + "/active")
  return true
})
