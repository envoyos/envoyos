/**
 * One serialized settings change. Keep the previous encrypted file through restart and readiness.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import {
  configurationPlan,
  type ConfigurationRequest,
  HostProviders,
  ProviderFile
} from "@envoyos/protocol/HostProviders"
import { Effect, FileSystem, Schedule, Schema } from "effect"

import { docker, type OperatorHost } from "./AppOperator.ts"
import { reload } from "./AppRoutes.ts"
import { provisionCache, removeCache, verifyCache } from "./ManagedCache.ts"
import { proveRoutes } from "./RouteProof.ts"

const active = "/providers/settings.json"
const pending = "configuration.pending"
const committed = "configuration.applied"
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
    project: Schema.String,
    restart: Schema.Boolean,
    edge: Schema.Boolean,
    reconcile: Schema.Boolean,
    cacheChanged: Schema.optionalKey(Schema.Boolean),
    digest: Schema.String
  })
)

const read = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  return (yield* fs.exists(active)) ? yield* Schema.decodeUnknownEffect(file)(yield* fs.readFileString(active)) : null
})

/** @internal */
export const write = Effect.fnUntraced(function*(path: string, text: string | null, mode = 0o644) {
  const fs = yield* FileSystem.FileSystem
  if (text === null) return yield* fs.remove(path, { force: true })
  const tmp = path + ".next"
  yield* fs.writeFileString(tmp, text, { mode })
  yield* fs.chmod(tmp, mode)
  yield* fs.rename(tmp, path)
})

const edgeOrigin = Effect.fnUntraced(
  function*(project: string, settings: typeof ProviderFile.Type | null, force = false) {
    const fs = yield* FileSystem.FileSystem
    const marker = "evidence/managed-storage"
    const target = settings?.storageFingerprint || null
    if ((yield* fs.exists(marker)) ? (yield* fs.readFileString(marker)) !== target : target !== null) {
      yield* write(marker, target)
    }
    const desired = !settings || settings.status.r2 === "environment" ? null : settings.storageOrigin
    if (!force && ((yield* fs.exists(origin)) ? (yield* fs.readFileString(origin)) === desired : desired === null)) {
      return
    }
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
  }
)

/** @internal */
export const restart = Effect.fnUntraced(function*(server: string) {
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

  // The private copy is the commit point. A crash can leave the journal behind after success.
  if (
    !state.reconcile && (yield* fs.exists(committed)) && sha256Hex(yield* fs.readFileString(committed)) === state.digest
  ) {
    return yield* fs.remove(pending)
  }

  yield* write(active, state.prior ? JSON.stringify(state.prior) : null)
  if (!state.restart) return yield* fs.remove(pending)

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

  if ((state.cacheChanged || state.reconcile) && state.prior?.cacheFingerprint) {
    yield* provisionCache(project, server, state.prior.cacheFingerprint)
  }
  yield* restart(server)
  if (state.cacheChanged || state.reconcile) {
    if (state.prior?.cacheFingerprint) yield* verifyCache(server)
    else yield* removeCache(project, server)
  }
  if (state.edge) yield* edgeOrigin(project, state.prior, true)
  yield* fs.remove(pending)
})

const drifted = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const stamp = (yield* fs.exists(committed)) ? sha256Hex(yield* fs.readFileString(committed)) : null
  const digest = (yield* fs.exists(active)) ? sha256Hex(yield* fs.readFileString(active)) : null
  return stamp !== digest
})

let baseline: { server: string; status: typeof HostProviders.Type } | undefined

/** @internal */
export const providers = Effect.fnUntraced(function*(host: OperatorHost) {
  if (yield* drifted) {
    const fs = yield* FileSystem.FileSystem
    const trusted = (yield* fs.exists(committed))
      ? (yield* Schema.decodeUnknownEffect(file)(yield* fs.readFileString(committed))).status
      : initial
    return { ...trusted, drift: true }
  }

  const settings = yield* read
  if (settings?.cacheFingerprint) {
    // Compose replaces the server during upgrades, losing the private network attachment.
    yield* provisionCache(host.project, host.server, settings.cacheFingerprint).pipe(
      Effect.catch(() => Effect.logWarning("Private cache unavailable. Check cache health in Console."))
    )
  }
  yield* edgeOrigin(host.project, settings)
  if (settings) return settings.status

  if (baseline?.server !== host.server) {
    const value = yield* docker(["exec", host.server, "node", "apps/server/dist/ProviderProbe.js", "status"])
    baseline = {
      server: host.server,
      status: yield* Schema.decodeUnknownEffect(Schema.fromJsonString(HostProviders))(value)
    }
  }

  return baseline.status
})

/** @internal */
export const runConfiguration = Effect.fnUntraced(
  function*(
    host: OperatorHost,
    request: typeof ConfigurationRequest.Type,
    progress: (message: string) => Effect.Effect<void, unknown, FileSystem.FileSystem>,
    resumed: boolean
  ) {
    const fs = yield* FileSystem.FileSystem
    const current = yield* providers(host)
    if (current.history?.some((entry) => entry.operation === request.operation)) return
    if (
      resumed && request.edit.action === "reconcile" && !current.drift && current.revision === request.edit.revision
    ) return
    if (resumed) return yield* Effect.fail("Interrupted change. Review the active revision before trying again.")

    const { edit } = request
    const plan = configurationPlan(current, edit)
    if ((yield* fs.exists(pending)) || !plan || (plan.restart && !request.approveRestart)) {
      return yield* Effect.fail("Settings changed or the restart was not approved. Review the current settings.")
    }

    const mount = yield* docker([
      "inspect",
      "--format",
      "{{range .Mounts}}{{if eq .Destination \"/providers\"}}{{.RW}}{{end}}{{end}}",
      host.server
    ])
    if (mount !== "false") return yield* Effect.fail("Expected a read-only settings mount on the Compose server.")

    if (edit.action === "reconcile") {
      const prior = yield* Schema.decodeUnknownEffect(file)(yield* fs.readFileString(committed))
      yield* write(
        pending,
        JSON.stringify({ prior, project: host.project, restart: true, edge: true, reconcile: true, digest: "" }),
        0o600
      )
      yield* recoverProviders(host.project)
      return
    }

    const prior = yield* read
    if (
      plan.provider === "telegram" &&
      (edit.action === "rollback" ||
        (edit.action === "provider" && (edit.mode === "apply" || edit.mode === "environment")))
    ) {
      yield* proveRoutes(host, ["api." + host.domain])
    }

    yield* progress("Validating settings")
    const ciphertext = yield* docker(
      ["exec", "-i", host.server, "node", "apps/server/dist/ProviderProbe.js"],
      JSON.stringify(request)
    ).pipe(
      Effect.mapError(() => "Validation failed. Check the settings, credentials and provider permissions.")
    )
    const next = yield* Schema.decodeUnknownEffect(file)(ciphertext)
    if (edit.action === "provider" && edit.mode === "test") return
    if (
      next.status.revision !== plan.revision || next.status.history?.[0]?.operation !== request.operation ||
      next.status.history[0].restart !== plan.restart || (yield* drifted)
    ) return yield* Effect.fail("Unexpected configuration revision.")

    const cacheChanged = next.cacheFingerprint !== prior?.cacheFingerprint
    const text = JSON.stringify(next)
    const digest = sha256Hex(text)
    yield* write(
      pending,
      JSON.stringify({
        prior,
        project: host.project,
        restart: plan.restart,
        edge: plan.edge,
        reconcile: false,
        cacheChanged,
        digest
      }),
      0o600
    )

    const result = yield* Effect.gen(function*() {
      yield* progress(plan.restart ? "Restarting the server and checking readiness" : "Applying without a restart")
      if (cacheChanged && next.cacheFingerprint) {
        yield* progress("Starting private Valkey")
        yield* provisionCache(host.project, host.server, next.cacheFingerprint)
      }
      yield* write(active, text)
      if (plan.restart) yield* restart(host.server)
      if (cacheChanged) {
        if (next.cacheFingerprint) yield* verifyCache(host.server)
        else yield* removeCache(host.project, host.server)
      }
      if (plan.edge) yield* edgeOrigin(host.project, next)
      yield* write(committed, text, 0o600)
    }).pipe(Effect.result)

    if (result._tag === "Failure") {
      yield* progress("Restoring the last working revision")
      yield* recoverProviders(host.project)
      return yield* Effect.fail("Configuration failed. The previous settings were restored.")
    }

    yield* fs.remove(pending)
  }
)
