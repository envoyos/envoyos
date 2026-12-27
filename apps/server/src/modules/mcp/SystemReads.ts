/**
 * Binds EnvoyOS's own MCP tools to the reads that the CLI and Console use.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, withTransaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { ToolFailed } from "@envoyos/mcp/Invocation"
import { type SystemRead, SystemReads } from "@envoyos/mcp/System"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import * as Summaries from "@envoyos/operations/Summaries"
import { externalReports } from "@envoyos/recovery/External"
import type { RecoveryConfig } from "@envoyos/recovery/RecoveryConfig"
import type { StorageConfig } from "@envoyos/storage/StorageConfig"
import type { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { runs } from "@envoyos/workflows/Schema"
import { and, asc, desc, eq, inArray } from "drizzle-orm"
import { Clock, Effect, type FileSystem, Layer, Schema } from "effect"
import type { HttpClient } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { storagePage } from "../storage/Inventory.ts"

const installed = Effect.gen(function*() {
  const db = yield* Database

  return yield* db.select({
    id: installations.id,
    slug: installations.slug,
    name: installations.name,
    release: installations.release,
    status: installations.status,
    healthy: installations.healthy
  }).from(installations).orderBy(asc(installations.slug))
})

const answer = Effect.fn("SystemReads.answer")(function*(apps: ServerConfig["apps"], read: SystemRead) {
  const db = yield* Database
  const rows = yield* installed
  const known = new Map<string, string>([
    ...apps.map((app) => [app.id, app.id] as const),
    ...rows.map((row) => [row.slug, row.id] as const)
  ])

  if ("app" in read.input && read.input.app !== undefined && !known.has(read.input.app)) {
    return yield* new ToolFailed({ message: "No installed app is named " + read.input.app + "." })
  }

  switch (read.name) {
    case "system.apps":
      return {
        apps: rows.map((row) => ({
          app: row.slug,
          name: row.name ?? row.release.manifest.name,
          version: row.release.version,
          status: row.status,
          healthy: row.healthy
        }))
      }

    case "system.runs": {
      const slugs = new Map<string, string>(rows.map((row) => [row.id, row.slug]))
      const { app, failed } = read.input
      const latest = yield* db.select({
        id: runs.id,
        app: runs.app,
        job: runs.job,
        status: runs.status,
        failure: runs.failure,
        message: runs.failureMessage,
        created: runs.created,
        updated: runs.updated
      }).from(runs).where(and(
        app === undefined ? undefined : eq(runs.app, known.get(app)!),
        failed ? inArray(runs.status, ["failed", "timed_out"]) : undefined
      )).orderBy(desc(runs.created), desc(runs.id)).limit(50)

      return { runs: latest.map((row) => ({ ...row, app: slugs.get(row.app) ?? row.app })) }
    }

    case "system.logs": {
      const { app, level, since, query } = read.input
      const words = query?.toLowerCase()
      const { from, to, truncated, rows } = yield* Diagnostics.read({ kind: "logs", app, level }, since)
      const found = rows.map(({ at, app, service, operation, outcome, reason, durationMs, trace, runId }) => ({
        at,
        app,
        operation,
        outcome,
        durationMs,
        trace,
        ...service !== undefined && { service },
        ...reason !== undefined && { reason },
        ...runId !== undefined && { runId }
      })).filter((row) =>
        words === undefined ||
        [row.operation, row.outcome, row.reason, row.service, row.trace].some((text) =>
          text?.toLowerCase().includes(words)
        )
      )

      return { from, to, truncated, entries: found.slice(0, 100) }
    }

    case "system.metrics":
      return { ...yield* Summaries.read([...known.keys(), ...known.values()], read.input.panel, read.input.since) }

    case "system.storage": {
      const { items } = yield* withTransaction(storagePage(undefined)).pipe(
        Effect.provideService(CurrentActor, { id: read.principal.owner, kind: "owner", fresh: false }),
        Effect.provideService(RequestContext, {
          apps: apps.map((app) => app.id),
          now: yield* Clock.currentTimeMillis,
          origin: "mcp",
          traceId: read.principal.trace
        })
      )

      return {
        apps: items.map(({ app, objects, bytes, reserved, retained, limit }) => ({
          app,
          files: objects,
          bytes,
          reserved,
          retained,
          limit
        }))
      }
    }

    case "system.backups":
      return { values: yield* externalReports }
  }
})

/**
 * Answers EnvoyOS's own tools from this server's state.
 *
 * @internal
 */
export const systemReads = (config: ServerConfig) =>
  Layer.effect(
    SystemReads,
    Effect.gen(function*() {
      const services = yield* Effect.context<
        Database | FileSystem.FileSystem | HttpClient.HttpClient | RecoveryConfig | StorageConfig | TelemetryConfig
      >()

      return (read: SystemRead) =>
        answer(config.apps, read).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.JsonObject)),
          Effect.provide(services),
          Effect.tapError((error) =>
            error instanceof ToolFailed
              ? Effect.void
              : Effect.logWarning("A system read failed", { name: read.name, error })
          ),
          Effect.mapError((error) =>
            error instanceof ToolFailed ? error : new ToolFailed({ message: "EnvoyOS could not read this right now." })
          )
        )
    })
  )
