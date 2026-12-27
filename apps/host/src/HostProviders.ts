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
  ProviderFile,
  type ProviderResult
} from "@envoyos/protocol/HostProviders"
import { Effect, FileSystem, Schedule, Schema } from "effect"

import type { OperatorHost } from "./AppOperator.ts"
import { reload } from "./AppRoutes.ts"
import { composeService, docker } from "./Docker.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"
import { provisionCache, removeCache, verifyCache } from "./ManagedCache.ts"
import { checkProviders, restored, summarize, testBatch } from "./ProviderBatch.ts"
import { proveRoutes } from "./RouteProof.ts"
import { writeText } from "./StateFile.ts"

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

const readText = Effect.fnUntraced(
  function*(path: string) {
    const fs = yield* FileSystem.FileSystem
    return (yield* fs.exists(path)) ? yield* fs.readFileString(path) : null
  },
  (effect, path) =>
    Effect.mapError(effect, () => new HostStateInvalid({ message: "Cannot read " + path + ".", file: path }))
)

const decode = Effect.fnUntraced(function*(path: string) {
  const text = yield* readText(path)
  if (text === null) return null
  return yield* Schema.decodeUnknownEffect(file)(text).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Unreadable provider settings in " + path + ".", file: path })
    )
  )
})

const read = decode(active)

/**
 * Write a provider file, or remove it when the text is null.
 * @internal
 */
export const write = Effect.fnUntraced(
  function*(path: string, text: string | null, mode = 0o644) {
    const fs = yield* FileSystem.FileSystem
    if (text === null) return yield* fs.remove(path, { force: true })
    yield* writeText(path, text, mode)
  },
  (effect, path) =>
    Effect.mapError(effect, () => new HostStateInvalid({ message: "Cannot write " + path + ".", file: path }))
)

const edgeOrigin = Effect.fnUntraced(
  function*(project: string, settings: typeof ProviderFile.Type | null, force = false) {
    const marker = "evidence/managed-storage"
    const target = settings?.storageFingerprint || null
    if ((yield* readText(marker)) !== target) yield* write(marker, target)
    const desired = !settings || settings.status.r2 === "environment" ? null : settings.storageOrigin
    if (!force && (yield* readText(origin)) === desired) return
    const edge = yield* composeService(project, "edge")
    if (!/^[a-f0-9]{64}$/.test(edge)) {
      return yield* new HostPrecondition({ message: "The edge is unavailable.", next: "Run envoyos start." })
    }
    yield* write(origin, desired)
    yield* docker(["exec", edge, "sh", "-ec", "node /etc/caddy/edge.mjs && " + reload])
  }
)

/**
 * Restart the server and wait until it is healthy.
 * @internal
 */
export const restart = Effect.fnUntraced(function*(server: string) {
  yield* docker(["restart", server])
  yield* docker(["exec", server, "node", "apps/server/bundle/Healthcheck.js"]).pipe(
    Effect.retry({ schedule: Schedule.spaced("2 seconds"), times: 14 })
  )
})

/**
 * Roll back an interrupted provider change from its journal.
 * @internal
 */
export const recoverProviders = Effect.fnUntraced(function*(project: string) {
  const journal = yield* readText(pending)
  if (journal === null) return
  const state = yield* Schema.decodeUnknownEffect(rollback)(journal).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Unreadable provider rollback journal.", file: pending }))
  )
  if (state.project !== project) {
    return yield* new RecoveryRefused({
      message: "Provider rollback belongs to a different project.",
      reason: "Mismatch"
    })
  }

  // The private copy is the commit point. A crash can leave the journal behind after success.
  const stamp = yield* readText(committed)
  if (!state.reconcile && stamp !== null && sha256Hex(stamp) === state.digest) return yield* write(pending, null)

  yield* write(active, state.prior ? JSON.stringify(state.prior) : null)
  if (!state.restart) return yield* write(pending, null)

  const server = yield* composeService(project, "server", { all: true })
  if (!/^[a-f0-9]{64}$/.test(server)) {
    return yield* new HostStateInvalid({ message: "Expected one server for provider rollback." })
  }

  if ((state.cacheChanged || state.reconcile) && state.prior?.cacheFingerprint) {
    yield* provisionCache(project, server, state.prior.cacheFingerprint)
  }
  yield* restart(server)
  if (state.cacheChanged || state.reconcile) {
    if (state.prior?.cacheFingerprint) yield* verifyCache(server)
    else yield* removeCache(project, server)
  }
  if (state.edge) yield* edgeOrigin(project, state.prior, true)
  yield* write(pending, null)
})

const drifted = Effect.gen(function*() {
  const stamp = yield* readText(committed)
  const current = yield* readText(active)
  return (stamp === null ? null : sha256Hex(stamp)) !== (current === null ? null : sha256Hex(current))
})

let baseline: { server: string; status: typeof HostProviders.Type } | undefined

/**
 * The provider configuration status for Console.
 * @internal
 */
export const providers = Effect.fnUntraced(function*(host: OperatorHost) {
  if (yield* drifted) return { ...(yield* decode(committed))?.status ?? initial, drift: true }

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
    const value = yield* docker(["exec", host.server, "node", "apps/server/bundle/ProviderProbe.js", "status"])
    baseline = {
      server: host.server,
      status: yield* Schema.decodeUnknownEffect(Schema.fromJsonString(HostProviders))(value).pipe(
        Effect.mapError(() => new HostStateInvalid({ message: "The server returned unreadable provider status." }))
      )
    }
  }

  return baseline.status
})

/**
 * Apply a provider configuration request and report progress. A batch also reports one result per provider, and
 * returns a summary when only some were saved.
 * @internal
 */
export const runConfiguration = Effect.fnUntraced(
  function*<E>(
    host: OperatorHost,
    request: typeof ConfigurationRequest.Type,
    progress: (
      message: string,
      results?: ReadonlyArray<typeof ProviderResult.Type>
    ) => Effect.Effect<void, E, FileSystem.FileSystem>,
    resumed: boolean
  ) {
    const current = yield* providers(host)
    if (current.history?.some((entry) => entry.operation === request.operation)) return
    if (
      resumed && request.edit.action === "reconcile" && !current.drift && current.revision === request.edit.revision
    ) return
    if (resumed) {
      return yield* new ReviewChanged({
        message: "Interrupted change. Review the active revision before trying again."
      })
    }

    const { edit } = request
    const plan = configurationPlan(current, edit)
    if ((yield* readText(pending)) !== null || !plan || (plan.restart && !request.approveRestart)) {
      return yield* new ReviewChanged({
        message: "Settings changed or the restart was not approved. Review the current settings."
      })
    }

    const mount = yield* docker([
      "inspect",
      "--format",
      "{{range .Mounts}}{{if eq .Destination \"/providers\"}}{{.RW}}{{end}}{{end}}",
      host.server
    ])
    if (mount !== "false") {
      return yield* new HostStateInvalid({ message: "Expected a read-only settings mount on the Compose server." })
    }

    if (edit.action === "reconcile") {
      const prior = yield* decode(committed)
      if (prior === null) {
        return yield* new HostStateInvalid({ message: "No applied provider settings to reconcile.", file: committed })
      }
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
    const batch = edit.action === "batch" ? yield* testBatch(host, request, edit) : undefined
    if (batch) {
      yield* progress("Tested the settings", batch.results)
      if (!batch.file) return yield* new HostUsage({ message: "No setting passed its test. Nothing was changed." })
    }

    const next = batch?.file ?? (yield* checkProviders(host.server, request).pipe(
      Effect.flatMap((text) =>
        Schema.decodeUnknownEffect(file)(text).pipe(
          Effect.mapError(() => new HostStateInvalid({ message: "The server returned unreadable provider settings." }))
        )
      )
    ))
    if (edit.action === "provider" && edit.mode === "test") return
    if (
      next.status.revision !== plan.revision || next.status.history?.[0]?.operation !== request.operation ||
      next.status.history[0].restart !== plan.restart || (yield* drifted)
    ) return yield* new HostStateInvalid({ message: "Unexpected configuration revision." })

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
      if (batch) yield* progress("Restored the last working revision", restored(batch.results))
      return yield* new HostStateInvalid({
        message: "Configuration failed. The previous settings were restored.",
        file: active
      })
    }

    yield* write(pending, null)
    return batch && summarize(batch.results)
  }
)
