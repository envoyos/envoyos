/**
 * Test the same restricted pool used for requests. Keep diagnostics inside the container.
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Clock, Context, Duration, Effect, FileSystem, Layer, Option, Ref, Schedule } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServerResponse } from "effect/http"

import type { MigrationError } from "./Database.ts"
import { issuerTransport } from "./Installation.ts"
import * as RuntimeConfig from "./RuntimeConfig.ts"

/** @internal */
type Capability = "unknown" | "disabled" | "available" | "unavailable"

type Contact = { readonly at: number; readonly connected: boolean }

/**
 * The worker's last exchange with the issuer. The worker writes it and the health probe reads it, and both run in the
 * application's one process.
 * @internal
 */
export const WorkerContact = Context.Reference<Ref.Ref<Contact | undefined>>("@envoyos/runtime/WorkerContact", {
  defaultValue: () => Ref.makeUnsafe<Contact | undefined>(undefined)
})

/** @internal */
export const recordWorkerContact = Effect.fnUntraced(function*(connected: boolean) {
  const at = yield* Clock.currentTimeMillis

  yield* Ref.set(yield* WorkerContact, { at, connected })
})

/**
 * Any failure, including a timeout, reads as an unreachable issuer. The scope releases the unread body.
 * @internal
 */
export const reach = (client: HttpClient.HttpClient, issuer: string) =>
  HttpClient.withScope(client).get(issuer + "/health/ready").pipe(
    Effect.map((response) => response.status === 200),
    Effect.scoped,
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.timeout("1500 millis"),
    // Readiness reports the issuer as unreachable. The log keeps the reason.
    Effect.tapCause((cause) =>
      Effect.logWarning("Issuer health check failed", cause).pipe(Effect.annotateLogs({ reason: "IssuerUnreachable" }))
    ),
    Effect.orElseSucceed(() => false)
  )

/** @internal */
export const probe = Effect.fnUntraced(function*(
  verify: Effect.Effect<void, MigrationError>,
  stats: Effect.Effect<{ used: number; max: number; pending?: number }>,
  minimum: number,
  issuer: Effect.Effect<boolean> | undefined,
  required: boolean,
  checkout: Effect.Effect<number | null> = Effect.succeed(null)
) {
  let lastSuccess: number | null = null
  const sample = Effect.gen(function*() {
    let poolCheckoutMs: number | null = null
    const read = Effect.gen(function*() {
      poolCheckoutMs = yield* checkout
      yield* verify
    })
    const [result, [elapsed, connected]] = yield* Effect.all([
      read.pipe(Effect.timeout("1200 millis"), Effect.result),
      Effect.timed(issuer ?? Effect.succeed(null))
    ], { concurrency: "unbounded" })
    const { used, max, pending } = yield* stats
    const database = max < minimum ? "undersized" : result._tag === "Success" ?
      "ready" :
      result.failure._tag === "MigrationError" && result.failure.reason !== "Database" ?
      "migration" :
      used >= max
      ? "saturated"
      : "unavailable"
    const ready = database === "ready" && (!required || connected === true)
    const sampledAt = yield* Clock.currentTimeMillis
    if (ready) lastSuccess = sampledAt
    return {
      sampledAt,
      poolPending: pending ?? 0,
      poolCheckoutMs,
      issuerMs: Math.round(Duration.toMillis(elapsed)),
      lastSuccess,
      database,
      used,
      max,
      ready,
      issuer: connected === null ? "disabled" : connected ? "available" : "unavailable"
    }
  })
  return yield* Effect.cachedWithTTL(sample, "2 seconds")
})

/**
 * Supply the complete journal verification used at startup. Local development can omit the issuer.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export function health(
  app: Manifest,
  verify: Effect.Effect<void, MigrationError, PgClient.PgClient>,
  options?: { readonly local?: boolean; readonly capabilities?: () => { ai: Capability; storage: Capability } }
) {
  return Layer.unwrap(Effect.gen(function*() {
    const sql = yield* PgClient.PgClient
    const client = yield* HttpClient.HttpClient
    const issuer = yield* RuntimeConfig.optionalIssuer
    const transport = Option.isSome(issuer) ? yield* issuerTransport(issuer.value) : undefined
    const managed = yield* RuntimeConfig.probeFile
    const { id, version, format } = app
    const sample = yield* probe(
      verify.pipe(Effect.provideService(PgClient.PgClient, sql)),
      sql.poolStats,
      app.database?.minimum ?? 1,
      transport ? reach(client, transport.address) : undefined,
      !options?.local && (app.database?.requiresIssuer ?? true),
      managed ?
        Effect.scoped(Effect.timed(sql.reserve)).pipe(
          Effect.map(([duration]) => Math.round(Duration.toMillis(duration))),
          Effect.orElseSucceed(() => null)
        ) :
        undefined
    )
    const startedAt = yield* Clock.currentTimeMillis
    const fs = yield* FileSystem.FileSystem
    const contact = yield* WorkerContact
    let written: number | undefined
    const check = Effect.gen(function*() {
      const status = yield* sample
      if (managed && written !== status.sampledAt) {
        const last = yield* Ref.get(contact)
        const worker = !app.jobs?.length || options?.local ? "disabled" : !last ?
          status.sampledAt - startedAt > 60000 ? "stopped" : "starting" :
          status.sampledAt - last.at > 60000
          ? "stopped"
          : last.connected
          ? "available"
          : "unavailable"
        const details = { ...options?.capabilities?.(), ...status, transport: transport?.mode, worker }
        const path = "/tmp/envoyos-health"

        yield* Effect.gen(function*() {
          yield* fs.writeFileString(path + ".new", JSON.stringify(details), { mode: 0o600 })
          yield* fs.rename(path + ".new", path)
          yield* fs.writeFileString(path + ".ready", (status.ready ? "1" : "0") + "\n", { mode: 0o600 })
          written = status.sampledAt
        }).pipe(Effect.catch((error) => Effect.logWarning("Cannot write application diagnostics", error)))
      }
      return status.ready
    })
    if (managed) yield* check.pipe(Effect.repeat({ schedule: Schedule.spaced("15 seconds") }), Effect.forkScoped)
    return Layer.merge(
      HttpRouter.add(
        "GET",
        "/health/live",
        HttpServerResponse.empty({ status: 204, headers: { "cache-control": "no-store" } })
      ),
      HttpRouter.add(
        "GET",
        "/health",
        check.pipe(
          Effect.map((ready) =>
            HttpServerResponse.jsonUnsafe(
              { id, version, format, ready },
              { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } }
            )
          )
        )
      )
    )
  }))
}
