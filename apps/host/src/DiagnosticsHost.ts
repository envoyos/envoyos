/**
 * Measure the local Docker host and this project's services. Keep resource changes behind a fresh approved revision.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import {
  Capacity,
  ConnectionBudget,
  DatabaseStatus,
  type DiagnosticsHost,
  Incident,
  type ResourceLimits,
  type ResourceRequest
} from "@envoyos/protocol/DiagnosticsHost"
import { Clock, Effect, FileSystem, Schema } from "effect"

import { checkOrigin, composeFile, logLimits, poolProblem, resourceLimits } from "./AppCompose.ts"
import { databaseName, updateConnections } from "./AppDatabase.ts"
import { inspectApp } from "./AppDiagnostics.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { container } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active, summary } from "./AppState.ts"
import { budgetSql } from "./ConnectionBudget.ts"
import { docker, psql } from "./Docker.ts"
import { CapacityExceeded, HostStateInvalid, RecoveryRefused, ReviewChanged } from "./HostError.ts"
import { directory } from "./PointRecords.ts"
import { write } from "./StateFile.ts"

type Limits = typeof ResourceLimits.Type
type Snapshot = typeof DiagnosticsHost.Type
type Episode = typeof Incident.Type
type Managed = typeof Agent.Type["managed"]

const capacity = Effect.fnUntraced(function*(postgres: string) {
  const output = yield* docker([
    "exec",
    postgres,
    "sh",
    "-ec",
    `
  awk '/^MemTotal:|^MemAvailable:/ {print int($2/1024)}' /proc/meminfo
  awk '{print $1}' /proc/loadavg
  getconf _NPROCESSORS_ONLN
  df -Pk "$PGDATA" | awk 'NR==2 { print int($2/1024),int($4/1024) }'`
  ])
  const [memoryMiB, availableMiB, load, cores, diskMiB, freeDiskMiB] = output.split(/\s+/).map(Number)
  return yield* Schema.decodeUnknownEffect(Capacity)({ memoryMiB, availableMiB, load, cores, diskMiB, freeDiskMiB })
    .pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot measure the host capacity." }))
    )
})

/**
 * The reason the host cannot fit new limits, if any.
 * @internal
 */
export function shortage(host: typeof Capacity.Type, next: Limits, existingMiB: number) {
  if (next.cpu > host.cores) return "The CPU limit exceeds the host's core count."
  if (next.memoryMiB > host.memoryMiB || next.memoryMiB - existingMiB > host.availableMiB - 256) {
    return "Insufficient available RAM after reserving 256 MiB for the host."
  }
  if (host.freeDiskMiB < 1024) return "Free at least 1 GiB on the PostgreSQL volume before deploying."
}

/**
 * The disk space a deployment needs for its database, in MiB.
 * @internal
 */
export function deploymentSpace(databaseBytes: number) {
  // Keep room for a closed point and its verified replacement, including WAL for both copies.
  return Math.max(1024, Math.ceil(3 * databaseBytes / 1048576) + 64)
}

/**
 * Check that the host has room for an app's next deployment.
 * @internal
 */
export const capacityCheck = Effect.fnUntraced(function*(host: OperatorHost, id: string, site = false) {
  const path = directory(host, id)
  const current = yield* active(path)
  const postgres = yield* host.postgres
  const resources = yield* capacity(postgres)

  if (!site) {
    const limits = yield* resourceLimits(path)
    const running = current && (yield* Effect.isSuccess(container(current.app)))
    const problem = shortage(resources, limits, running ? limits.memoryMiB : 0)
    if (problem) return yield* new CapacityExceeded({ message: problem })
  }

  const bytes = current && !site ?
    Number(
      yield* psql(postgres, "postgres", "SELECT pg_database_size('" + databaseName(id) + "');\n", { user: "postgres" })
    ) :
    0
  if (!Number.isSafeInteger(bytes) || bytes < 0) {
    return yield* new HostStateInvalid({ message: "Cannot measure the application database." })
  }

  const requiredDiskMiB = deploymentSpace(bytes)
  if (resources.freeDiskMiB < requiredDiskMiB) {
    return yield* new CapacityExceeded({
      message: "The PostgreSQL volume needs " + requiredDiskMiB + " MiB free for safe deployment.",
      required: requiredDiskMiB * 1048576,
      available: resources.freeDiskMiB * 1048576
    })
  }

  return { requiredDiskMiB, freeDiskMiB: resources.freeDiskMiB }
})

const equalLimits = (a: Limits, b: Limits) =>
  a.cpu === b.cpu && a.memoryMiB === b.memoryMiB && a.connections === b.connections

/**
 * Change an app's CPU, memory and connection limits.
 * @internal
 */
export const setResources = Effect.fn("Agent.setResources")(
  function*(host: OperatorHost, request: typeof ResourceRequest.Type) {
    const { id, slug, revision, expected, cpu, memoryMiB, connections } = request
    const next = { cpu, memoryMiB, connections }
    const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug })).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Unexpected application operator response." }))
    )
    if (row.id !== id || row.revision !== revision || row.pending || row.status !== "active") {
      return yield* new ReviewChanged({ message: "Refresh the app and check its state." })
    }

    const fs = yield* FileSystem.FileSystem
    const path = directory(host, id)
    const current = yield* active(path)
    if (
      !current?.app.managed || current.app.id !== id || current.app.slug !== slug ||
      current.app.project !== host.project
    ) return yield* new HostStateInvalid({ message: "Wrong host for this application." })
    const { app, dir } = current
    const signed = yield* readSigned(dir + "/release.json")
    if (
      row.digest !== signed.digest || row.image !== app.image ||
      row.origin !== app.origin
    ) return yield* new RecoveryRefused({ message: "Restore the matching deployment kit.", reason: "Mismatch" })
    const profile = signed.release.manifest.database
    const issue = poolProblem(profile, connections)
    if (issue) return yield* issue
    const previous = yield* resourceLimits(path, profile)
    if (equalLimits(previous, next)) return
    if (!equalLimits(previous, expected)) {
      return yield* new ReviewChanged({ message: "Resource limits changed. Refresh and review again." })
    }

    const postgres = yield* host.postgres
    const stopped = yield* fs.exists(path + "/stopped").pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the app state.", file: path + "/stopped" }))
    )
    const problem = shortage(yield* capacity(postgres), next, stopped ? 0 : previous.memoryMiB)
    if (problem) return yield* new CapacityExceeded({ message: problem })

    // Commit the durable policy last. A restarted request re-applies the same staged container and role limits.
    const logging = yield* logLimits
    const apply = Effect.fnUntraced(function*(limits: Limits) {
      yield* write(dir + "/compose.json", composeFile(app, limits, logging))
      if (!stopped) {
        yield* start(host, dir, app, limits.connections)
        yield* checkOrigin(app)
      }
    })
    yield* updateConnections(postgres, id, connections)
    yield* apply(next).pipe(
      Effect.andThen(write(path + "/resources.json", next)),
      Effect.tapError(() =>
        updateConnections(postgres, id, previous.connections).pipe(
          Effect.andThen(apply(previous)),
          Effect.catchCause((cause) => Effect.logError("Rollback failed", cause))
        )
      )
    )
  }
)

// Client backends include blocked queries. Clients queued in the app pool have no backend yet.
const sessionCounts = `
  'sessions',count(*),
  'active',count(*) FILTER (WHERE state='active'),
  'idle',count(*) FILTER (WHERE state='idle'),
  'migrating',count(*) FILTER (WHERE usename='migrator' OR usename ~ '^app_[a-f0-9]{32}_m$'),
  'blocked',count(*) FILTER (WHERE wait_event_type='Lock')`

const clients = "FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND backend_type='client backend'"

// Aggregate only. Even a failed query must not expose current statements or application rows.
const aggregate = (postgres: string, name: string, sql: string) => {
  return psql(postgres, name, "SET statement_timeout = '5s';\n" + sql + ";\n", { user: "postgres" })
}

const connections = Effect.fnUntraced(function*(postgres: string) {
  const output = yield* aggregate(
    postgres,
    "postgres",
    `
    SELECT to_jsonb(budget) || (SELECT jsonb_build_object(${sessionCounts}) ${clients})
    FROM (${budgetSql}) budget`
  )
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ConnectionBudget))(output).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot measure the PostgreSQL connection budget." }))
  )
})

/**
 * A warning when PostgreSQL connections run low, if any.
 * @internal
 */
export function connectionPressure(
  budget: Pick<typeof ConnectionBudget.Type, "sessions" | "maximum" | "reserved" | "available">
) {
  if (budget.sessions >= budget.maximum - budget.reserved) {
    return "PostgreSQL has no ordinary connections free. Pause imports and release idle sessions."
  }
  if (budget.available < 0) {
    return "PostgreSQL is over budget. Lower app limits before installing more apps."
  }
}

const database = Effect.fnUntraced(function*(postgres: string, name: string, label: string) {
  const runtime = "CASE WHEN current_database()='workspace' THEN 'runtime' ELSE current_database() END"
  const output = yield* aggregate(
    postgres,
    name,
    `
 SELECT json_build_object(
  'name',current_database(),'bytes',pg_database_size(current_database()),
  'workload',CASE current_database() WHEN 'workspace' THEN 'core' WHEN 'engine' THEN 'engine' ELSE 'app' END,
  ${sessionCounts},
  'runtimeSessions',count(*) FILTER (WHERE usename=${runtime}),
  'runtimeActive',count(*) FILTER (WHERE usename=${runtime} AND state='active'),
  'longQueries',count(*) FILTER (WHERE state='active' AND query_start<now()-interval '30 seconds'),
  'idleTransactions',count(*) FILTER (WHERE state LIKE 'idle in transaction%'),
  'deadlocks',(SELECT deadlocks FROM pg_stat_database WHERE datname=current_database()),
  'limit',(SELECT nullif(rolconnlimit,-1) FROM pg_roles WHERE rolname=${runtime}),
  'indexes',(SELECT coalesce(sum(pg_indexes_size(relid)),0) FROM pg_stat_user_tables),
  'deadRows',(SELECT coalesce(sum(n_dead_tup),0) FROM pg_stat_user_tables)
 ) ${clients} AND datname=current_database()`
  )
  const decoded = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(DatabaseStatus))(output).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot measure the " + label + " database." }))
  )
  return { ...decoded, name: label }
})

/**
 * CPU and memory use by container ID.
 * @internal
 */
export type Usage = ReadonlyMap<string, { readonly cpu: string; readonly memory: string }>

/**
 * Sample CPU and memory of every running container once, keyed by full container ID. One refresh shares this sample
 * between the app inventory and the service list, because each `docker stats` call waits for a full sampling window.
 * @internal
 */
export const containerUsage = Effect.gen(function*() {
  const output = yield* docker(["stats", "--no-stream", "--no-trunc", "--format", "{{.ID}}|{{.CPUPerc}}|{{.MemUsage}}"])
  const usage: Usage = new Map(
    output.split("\n").flatMap((line) => {
      const [id, cpu, memory] = line.split("|")
      return /^[0-9a-f]{64}$/.test(id) ? [[id, { cpu, memory }] as const] : []
    })
  )

  return usage
})

const services = Effect.fnUntraced(function*(project: string, usage: Usage) {
  const ids = yield* docker([
    "ps",
    "--no-trunc",
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--format",
    "{{.ID}}|{{.Label \"com.docker.compose.service\"}}|{{.Status}}"
  ])
  const rows = ids.split("\n").map((line) => line.split("|")).filter(([id, name]) =>
    /^[0-9a-f]{64}$/.test(id) && /^[a-z0-9-]{1,64}$/.test(name)
  )
  return rows.map(([id, service, status]) => ({ service, status, ...usage.get(id) ?? { cpu: "—", memory: "—" } }))
})

/**
 * Open, update and close incident episodes from the current issues.
 * @internal
 */
export function updateIncidents(
  history: ReadonlyArray<Episode>,
  issues: ReadonlyMap<string, string>,
  now: number
): Array<Episode> {
  const open = new Map(history.filter((item) => item.resolved === null).map((item) => [item.key, item]))
  const result: Array<Episode> = []
  for (const [key, summary] of issues) {
    const item = open.get(key)
    result.push(
      item
        ? { ...item, summary, latest: now, count: item.count + 1 }
        : { key, summary, started: now, latest: now, count: 1, resolved: null, notified: false }
    )
  }
  const closed = history.flatMap((item) =>
    item.resolved !== null ? [item] : issues.has(item.key) ? [] : [{ ...item, resolved: now, notified: !item.notified }]
  )
  return [...result, ...closed.slice(0, 50)]
}

const alerts = Effect.fnUntraced(function*(host: OperatorHost, issues: ReadonlyMap<string, string>, now: number) {
  const file = host.project + "-incidents.json"
  const fs = yield* FileSystem.FileSystem
  const unreadable = () => new HostStateInvalid({ message: "Cannot read the host incident history.", file })
  const previous = (yield* fs.exists(file).pipe(Effect.mapError(unreadable)))
    ? yield* fs.readFileString(file).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Incident)))),
      Effect.mapError(unreadable)
    )
    : []
  const history = updateIncidents(previous, issues, now)
  // Persist the start time before sending. The owner inbox deduplicates a repeated transition on crash.
  yield* write(file, history)
  let sent = false
  for (const [index, item] of history.entries()) {
    if (item.notified) continue
    const ok = yield* Effect.isSuccess(
      host.request({
        action: "hostAlert",
        key: item.key,
        started: item.started,
        summary: item.summary,
        resolved: item.resolved !== null
      })
    )
    if (ok) {
      history[index] = { ...item, notified: true }
      sent = true
    } else yield* Effect.logWarning("Host incident delivery pending")
  }
  if (sent) yield* write(file, history)
  return history
})

/**
 * Collect host, service and app diagnostics for Console.
 * @internal
 */
export const diagnostics = Effect.fn("Agent.diagnostics")(function*(
  host: OperatorHost,
  managed: Managed,
  sample: Usage
) {
  const postgres = yield* host.postgres
  const [usage, containers, budget] = yield* Effect.all([
    capacity(postgres),
    services(host.project, sample),
    connections(postgres)
  ], { concurrency: 3 })
  const issues = new Map<string, string>()
  const pressure = connectionPressure(budget)
  if (pressure) issues.set("connections", pressure)
  const databases: Array<typeof DatabaseStatus.Type> = []
  const collect = Effect.fnUntraced(function*(name: string, label = name) {
    const probe = yield* Effect.result(database(postgres, name, label))
    if (probe._tag === "Success") databases.push(probe.success)
    else issues.set("probe." + name.replaceAll("_", "-"), label + " diagnostics unavailable. Check PostgreSQL.")
  })
  yield* collect("workspace")
  yield* collect("engine")
  const apps: Array<Snapshot["apps"][number]> = []
  if (usage.freeDiskMiB < Math.max(1024, usage.diskMiB / 10)) {
    issues.set("disk", "PostgreSQL storage is low. Check backups and database growth.")
  }
  if (usage.availableMiB < Math.max(256, usage.memoryMiB / 10)) {
    issues.set("memory", "Available RAM is low. Review container usage before installing another app.")
  }
  if (usage.load > usage.cores) {
    issues.set("load", "One-minute load exceeds the core count. Check CPU, storage and workers.")
  }
  for (const row of containers) {
    if (row.status.includes("unhealthy")) {
      issues.set("health." + row.service, row.service + " failed its container health check.")
    }
  }

  for (const app of managed) {
    if (app.static) continue

    yield* collect(databaseName(app.id), app.slug)
    const result = yield* Effect.result(inspectApp(host, app, issues))
    if (result._tag === "Success") apps.push(result.success)
    else {
      issues.set("app." + app.slug, app.slug + " diagnostics unavailable. Check its deployment and resource limits.")
    }
  }

  for (const row of databases) {
    const key = row.workload + "." + row.name
    if (row.limit !== null && row.limit > 0 && row.runtimeActive >= row.limit * 0.9) {
      issues.set("sessions." + key, row.name + " is near its runtime limit. Check pool waits and import concurrency.")
    }
    if (row.blocked || row.longQueries || row.idleTransactions) {
      issues.set(
        "queries." + key,
        row.name + " has slow queries, idle transactions or lock waits. Check blockers and close idle transactions."
      )
    }
  }
  const sampledAt = yield* Clock.currentTimeMillis
  return {
    sampledAt,
    capacity: usage,
    connections: budget,
    containers,
    databases,
    apps,
    incidents: yield* alerts(host, issues, sampledAt)
  } satisfies Snapshot
})
