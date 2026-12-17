/**
 * One serialized settings change. Keep the previous encrypted file through restart and readiness.
 * @stability unstable
 * @since 0.0.1
 */
import { type HostProviders, ProviderFile, type ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Effect, FileSystem, Schedule, Schema } from "effect"

import { docker, type OperatorHost } from "./AppOperator.ts"
import { reload } from "./AppRoutes.ts"
import { proveRoutes } from "./RouteProof.ts"

const active = "/providers/settings.json"
const pending = "/providers/rollback.json"
const origin = "/provider-origin/storage"
const initial: typeof HostProviders.Type = {
  revision: 0,
  r2: "environment",
  telegram: "environment",
  axiom: "environment"
}
const file = Schema.fromJsonString(ProviderFile)
const rollback = Schema.fromJsonString(
  Schema.Struct({
    prior: Schema.NullOr(ProviderFile),
    project: Schema.String
  })
)

const read = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  return (yield* fs.exists(active)) ? yield* Schema.decodeUnknownEffect(file)(yield* fs.readFileString(active)) : null
})

const write = Effect.fnUntraced(function*(path: string, text: string | null) {
  const fs = yield* FileSystem.FileSystem
  if (text === null) return yield* fs.remove(path, { force: true })
  const tmp = path + ".next"
  yield* fs.writeFileString(tmp, text, { mode: 0o644 })
  yield* fs.chmod(tmp, 0o644)
  yield* fs.rename(tmp, path)
})

const edgeOrigin = Effect.fnUntraced(function*(project: string, settings: typeof ProviderFile.Type | null) {
  const fs = yield* FileSystem.FileSystem
  const marker = "evidence/managed-storage"
  const target = settings?.storageFingerprint || null
  if ((yield* fs.exists(marker)) ? (yield* fs.readFileString(marker)) !== target : target !== null) {
    yield* write(marker, target)
  }
  const desired = !settings || settings.status.r2 === "environment" ? null : settings.storageOrigin
  if ((yield* fs.exists(origin)) ? (yield* fs.readFileString(origin)) === desired : desired === null) return
  const edge = yield* docker([
    "ps",
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--filter",
    "label=com.docker.compose.service=edge",
    "--quiet",
    "--no-trunc"
  ])
  if (!/^[a-f0-9]{64}$/.test(edge)) return yield* Effect.fail("The edge is unavailable.")
  yield* write(origin, desired)
  yield* docker(["exec", edge, "sh", "-ec", "node /etc/caddy/edge.mjs && " + reload])
})

const restart = Effect.fnUntraced(function*(server: string) {
  yield* docker(["restart", server])
  yield* docker(["exec", server, "node", "apps/server/dist/Healthcheck.js"]).pipe(
    Effect.retry({ schedule: Schedule.spaced("2 seconds"), times: 14 })
  )
})

/** @internal */
export const recoverProviders = Effect.fnUntraced(function*(project: string) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(pending))) return
  const state = yield* Schema.decodeUnknownEffect(rollback)(yield* fs.readFileString(pending))
  if (state.project !== project) return yield* Effect.fail("Provider rollback belongs to a different project.")
  yield* write(active, state.prior ? JSON.stringify(state.prior) : null)
  const server = yield* docker([
    "ps",
    "-a",
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--filter",
    "label=com.docker.compose.service=server",
    "--quiet",
    "--no-trunc"
  ])
  if (!/^[a-f0-9]{64}$/.test(server)) return yield* Effect.fail("Expected one server for provider rollback.")
  yield* restart(server)
  yield* edgeOrigin(project, state.prior)
  yield* fs.remove(pending)
})

/** @internal */
export const providers = Effect.fnUntraced(function*(host: OperatorHost) {
  const settings = yield* read
  yield* edgeOrigin(host.project, settings)
  return settings?.status ?? initial
})

/** @internal */
export const runProvider = Effect.fnUntraced(function*(host: OperatorHost, request: typeof ProviderRequest.Type) {
  const fs = yield* FileSystem.FileSystem
  const prior = yield* read
  if ((yield* fs.exists(pending)) || request.revision !== (prior?.status.revision ?? 0)) {
    return yield* Effect.fail("Provider settings changed. Refresh and try again.")
  }

  if (request.provider === "telegram" && (request.mode === "apply" || request.mode === "environment")) {
    yield* proveRoutes(host, ["api." + host.domain])
  }

  const ciphertext = yield* docker(
    ["exec", "-i", host.server, "node", "apps/server/dist/ProviderProbe.js"],
    JSON.stringify(request)
  ).pipe(
    Effect.mapError(() => "Provider check failed. Check credentials, service location and permissions.")
  )
  const next = yield* Schema.decodeUnknownEffect(file)(ciphertext)
  if (next.status.revision !== request.revision + 1) return yield* Effect.fail("Unexpected provider revision.")
  if (request.mode === "test") return
  yield* write(pending, JSON.stringify({ prior, project: host.project }))
  const result = yield* Effect.gen(function*() {
    yield* write(active, JSON.stringify(next))
    yield* restart(host.server)
    yield* edgeOrigin(host.project, next)
    yield* fs.remove(pending)
  }).pipe(Effect.result)
  if (result._tag === "Failure") {
    yield* recoverProviders(host.project)
    return yield* Effect.fail("Provider change failed. The previous settings were restored.")
  }
})
