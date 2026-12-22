/**
 * Inspect every managed application on a host pass: reconcile routes, sleep and restarts, report health and collect
 * the rows Console shows.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { sleeps } from "@envoyos/sdk/Application"
import { Clock, Effect, Option } from "effect"

import { attach, checkOrigin, runCompose } from "./AppCompose.ts"
import { databaseName } from "./AppDatabase.ts"
import { restartStopped } from "./AppDiagnostics.ts"
import { previousVersion } from "./AppImages.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { container, route } from "./AppRoutes.ts"
import { saved } from "./AppSettings.ts"
import { settle } from "./AppSleep.ts"
import { active, recover } from "./AppState.ts"
import { budgetSql } from "./ConnectionBudget.ts"
import type { Usage } from "./DiagnosticsHost.ts"
import { docker, psql } from "./Docker.ts"
import { ReleaseRejected } from "./HostError.ts"
import { write, writeText } from "./Installation.ts"
import { listed, stateFiles } from "./ManagedApps.ts"
import { directory } from "./PointRecords.ts"

/**
 * Inspect every managed app and return the rows, issues and free connection slots.
 * @internal
 */
export const inspectManaged = Effect.fnUntraced(function*(host: OperatorHost, usage: Usage) {
  const fs = yield* stateFiles
  const postgres = yield* host.postgres
  // The edge keeps routes in tmpfs. A restarted or replaced edge starts without them.
  const edge = yield* Effect.cached(
    Effect.flatMap(host.edge, (id) => docker(["inspect", "--format", "{{.Id}} {{.State.StartedAt}}", id]))
  )
  const sql = (query: string) => psql(postgres, "postgres", query + ";\n", { user: "postgres" })
  const slots = yield* sql(`SELECT available FROM (${budgetSql}) AS capacity`)
  const inspectionErrors: Array<string> = []
  const managed: Array<typeof Managed.Type> = []
  const rows = yield* listed(host)
  if (yield* fs.exists("recovered")) {
    // A kit can outlive its approvals. Resume each worker only after the owner checks its data and external services.
    for (const row of rows) {
      const path = directory(host, row.id)
      if (yield* fs.exists(path)) yield* writeText(path + "/stopped", "recovered")
    }
    yield* fs.remove("updates.json", { force: true })
    yield* fs.remove("updating.json", { force: true })
    yield* fs.remove("recovered")
  }
  for (const row of rows) {
    yield* Effect.gen(function*() {
      const path = directory(host, row.id)
      if (!row.pending) yield* recover(host, row)
      const current = yield* active(path)
      if (!current?.app.managed || current.app.project !== host.project || current.app.id !== row.id) return
      const { app, dir } = current
      const { release, publisher, digest } = yield* readSigned(dir + "/release.json")
      if (
        !row.pending && row.status === "active" &&
        (Boolean(app.static) !== (release.manifest.profile === "static") || row.digest !== digest ||
          row.image !== release.image || app.image !== release.image ||
          app.origin !== row.origin)
      ) {
        return yield* new ReleaseRejected({
          message: "Release mismatch. Restore the matching kit.",
          reason: "Mismatch"
        })
      }
      const file = "/exchange/out/" + row.id + ".dump"
      let exportUntil = 0
      if (yield* fs.exists(file)) {
        const info = yield* fs.stat(file)
        if (info.mtime._tag === "Some") exportUntil = info.mtime.value.getTime() + 900000
        if (exportUntil <= (yield* Clock.currentTimeMillis)) {
          yield* fs.remove(file)
          exportUntil = 0
        }
      }
      let id = app.static ? undefined : Option.getOrUndefined(yield* Effect.option(container(app)))
      let running = id !== undefined
      const stopped = yield* fs.exists(path + "/stopped")
      // Publish routes and networks only when what they depend on changed since the last publish.
      const marker = path + "/routed"
      const routed = Effect.fnUntraced(function*(...parts: Array<string>) {
        const state = [host.domain, yield* edge, ...parts].join(" ")
        const same = (yield* fs.exists(marker)) && (yield* fs.readFileString(marker)) === state
        return { same, save: writeText(marker, state) }
      })
      let cpu = ""
      let memory = ""
      let sleeping = false
      if (app.static) {
        if (!row.pending) {
          running = row.status === "active" && !stopped
          const state = yield* routed(String(running))
          if (!state.same) {
            yield* route(host, app, running)
            yield* state.save
          }
        }
      } else if (!row.pending && row.status === "active" && !stopped) {
        sleeping = yield* settle(path, dir, app, {
          eligible: sleeps(release.manifest) && exportUntil === 0,
          running,
          work: row.work ?? { busy: false, wakeAt: null }
        })
        if (sleeping) running = false
        else if (!running) {
          yield* attach(postgres, app)
          running = yield* restartStopped(host, dir, app)
          if (running) id = Option.getOrUndefined(yield* Effect.option(container(app)))
        }
        if (running && id !== undefined) {
          const state = yield* routed(postgres, id, String(row.revision))
          if (!state.same) {
            yield* attach(postgres, app)
            yield* route(host, app, true)
            yield* state.save
          }
          ;({ cpu, memory } = usage.get(id) ?? { cpu, memory })
        }
      } else if (!row.pending && running && (row.status === "disabled" || row.status === "removed" || stopped)) {
        yield* route(host, app, false)
        yield* fs.remove(marker, { force: true })
        yield* runCompose(dir, app, row.status === "removed" ? "down" : "stop")
        running = false
      }
      // A sleeping app keeps its routes and the health of its last wake.
      let healthy = sleeping && row.healthy
      if (!row.pending && row.status === "active" && !sleeping) {
        healthy = running && !stopped && (yield* Effect.isSuccess(checkOrigin(app)))
        if (healthy !== row.healthy) {
          yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy })
        }
      }
      const databaseBytes = app.static
        ? 0
        : Number(yield* sql("SELECT pg_database_size('" + databaseName(row.id) + "')"))
      const previous = yield* previousVersion(dir, app)
      let rollback
      if (previous && previous.publisher === publisher && previous.digest !== digest && row.status === "active") {
        const source = previous.digest + ".json"
        if (!(yield* fs.exists(source))) yield* write(source, previous.signed)
        const optional = previous.release.manifest.capabilities.optional
        rollback = {
          version: previous.release.version,
          digest: previous.digest,
          grants: row.grants?.filter((grant) => optional.includes(grant)) ?? []
        }
      }
      managed.push({
        paused: stopped,
        ...sleeping ? { sleeping } : {},
        ...rollback ? { rollback } : {},
        ...app.static ? { static: true as const } : {},
        id: row.id,
        slug: row.slug,
        revision: row.revision,
        healthy,
        running,
        status: row.status,
        version: row.version,
        origin: row.origin,
        exportUntil,
        fields: release.manifest.settings ?? [],
        configured: Object.keys(yield* saved(dir)),
        cpu,
        memory,
        databaseBytes
      })
    }).pipe(Effect.catch(() => {
      inspectionErrors.push(
        "Couldn’t verify " + row.slug + ". Check its signed release, recovery kit and database."
      )
      return Effect.logWarning("Could not inspect application " + row.slug)
    }))
  }
  return { managed, inspectionErrors, capacity: Math.max(0, Number(slots)) }
})
