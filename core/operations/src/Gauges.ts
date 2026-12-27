/**
 * Read-only operational measurements shared by Console and telemetry collection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { runs as agents } from "@envoyos/agents/Schema"
import { boundary, budgetDimensions } from "@envoyos/ai/Budgets"
import { limits, requests } from "@envoyos/ai/Schema"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { deliveries, outbox, subscribers } from "@envoyos/events/Schema"
import { devices } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { deployment } from "@envoyos/integrations/Authority"
import { connections } from "@envoyos/integrations/Schema"
import { clients } from "@envoyos/mcp/Schema"
import { deliveries as notifications } from "@envoyos/notifications/Schema"
import { objects } from "@envoyos/storage/uploads/Schema"
import { leaseMs } from "@envoyos/workflows/machines/Access"
import { machines } from "@envoyos/workflows/machines/Schema"
import { attempts, runs } from "@envoyos/workflows/Schema"
import { list as workerPolicies } from "@envoyos/workflows/WorkerPolicies"
import { and, count, eq, gt, gte, inArray, isNotNull, isNull, lte, min, or, sql } from "drizzle-orm"
import { Clock, Effect, Metric } from "effect"

const age = (now: number, oldest: number | null) => oldest === null ? 0 : Math.max(0, (now - oldest) / 1000)

const workflows = Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number) {
  const db = yield* Database
  const [queue] = yield* db.select({ total: count(), oldest: min(runs.due) }).from(runs).where(and(
    or(inArray(runs.app, apps), isNotNull(runs.installationRevision)),
    inArray(runs.status, ["queued", "retrying", "waiting_capacity", "dispatching"]),
    gt(runs.deadline, now),
    lte(runs.due, now)
  ))
  const limits = yield* workerPolicies()
  const [installed] = yield* db.select({ running: count() }).from(runs).where(and(
    isNotNull(runs.installationRevision),
    inArray(runs.app, limits.map((item) => item.app)),
    inArray(runs.status, ["running", "cancelling"])
  ))
  const capacity = limits.reduce((sum, item) => sum + item.concurrency, 0)
  const workers = yield* db.select({
    heartbeat: machines.heartbeat,
    slots: sql`least(${machines.capacity},${machines.advertised})`.mapWith(Number),
    busy: count(runs.id)
  }).from(machines).innerJoin(devices, eq(devices.id, machines.id)).leftJoin(
    attempts,
    and(
      eq(attempts.machine, sql`${machines.id}::text`),
      gt(attempts.lease, now),
      isNull(attempts.finished)
    )
  ).leftJoin(runs, and(eq(runs.id, attempts.run), isNull(runs.installationRevision))).where(and(
    inArray(devices.app, apps),
    eq(devices.revoked, false),
    gt(devices.expires, now),
    gt(machines.capacity, 0),
    eq(machines.draining, false)
  )).groupBy(machines.id)
  const online = workers.filter((worker) => worker.heartbeat !== null && worker.heartbeat > now - leaseMs)
  const slots = online.reduce((sum, worker) => sum + worker.slots, 0)
  const busy = online.reduce((sum, worker) => sum + worker.busy, 0)

  return {
    workflows_queued: queue.total,
    workflows_oldest_seconds: age(now, queue.oldest),
    installed_jobs_running: installed.running,
    installed_jobs_capacity: capacity,
    machines_stale: workers.length - online.length,
    machines_slots: slots,
    machines_busy: busy,
    ...slots > 0 ? { machines_utilization_percent: 100 * busy / slots } : {}
  }
})

const backlog = Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number) {
  const db = yield* Database
  const rows = yield* db.select({
    subscriber: subscribers.id,
    pending: count(outbox.id),
    oldest: min(outbox.occurred)
  }).from(subscribers).leftJoin(
    deliveries,
    and(
      eq(deliveries.subscriber, subscribers.id),
      inArray(deliveries.state, ["pending", "claimed", "retry"])
    )
  ).leftJoin(outbox, and(eq(deliveries.event, outbox.id), inArray(outbox.app, [...apps, "system"]))).groupBy(
    subscribers.id
  )

  return rows.map((row) => ({ subscriber: row.subscriber, pending: row.pending, seconds: age(now, row.oldest) }))
})

const spending = Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number, from: number) {
  const db = yield* Database
  const environment = yield* deployment
  const totals = yield* db.select({
    app: requests.app,
    input: sql`coalesce(sum(${requests.input}), 0)`.mapWith(Number),
    output: sql`coalesce(sum(${requests.output}), 0)`.mapWith(Number),
    cached: sql`coalesce(sum(${requests.cached}), 0)`.mapWith(Number),
    settled: sql`coalesce(sum(${requests.cost}), 0)`.mapWith(Number),
    reserved: sql`coalesce(sum(${requests.reserved}) filter (where ${requests.cost} is null), 0)`.mapWith(Number)
  }).from(requests).where(and(
    // The owner leads the period index, so the totals read one owner's month instead of every request since then.
    eq(requests.owner, sql`(select ${owner.id} from ${owner})`),
    eq(requests.environment, environment),
    gte(requests.started, from)
  )).groupBy(requests.app)

  const filters = budgetDimensions.map((field) =>
    sql`(${limits.config}->>${field} is null or ${limits.config}->>${field} = ${requests[field]})`
  )
  const start = sql`case ${limits.config}->>'period'
    when 'day' then ${boundary("day", now)}::bigint
    when 'week' then ${boundary("week", now)}::bigint
    else ${boundary("month", now)}::bigint end`
  const usage = yield* db.select({
    percent: sql`100.0 * sum(coalesce(${requests.cost}, ${requests.reserved})) /
      nullif((${limits.config}->>'limit')::numeric, 0)`.mapWith(Number)
  }).from(limits).innerJoin(
    requests,
    and(
      eq(requests.owner, limits.owner),
      eq(requests.environment, limits.environment),
      gte(requests.started, start),
      ...filters
    )
  ).where(eq(limits.environment, environment)).groupBy(limits.id)

  return {
    ...Object.fromEntries(apps.flatMap((app) => {
      const total = totals.find((row) => row.app === app)

      return [
        [app + ".ai_app_spend_microdollars", total?.settled ?? 0],
        [app + ".ai_input_tokens", total?.input ?? 0],
        [app + ".ai_output_tokens", total?.output ?? 0],
        [app + ".ai_cached_tokens", total?.cached ?? 0]
      ]
    })),
    ai_spend_microdollars: totals.reduce((sum, row) => sum + row.settled, 0),
    ai_reserved_microdollars: totals.reduce((sum, row) => sum + row.reserved, 0),
    ai_budget_percent: usage.reduce((peak, row) => Math.max(peak, row.percent ?? 0), 0)
  }
})

const readers = {
  workflows,
  ai: spending,
  database: Effect.fnUntraced(function*() {
    const db = yield* Database
    const [row] = yield* db.select({
      database_size_bytes: sql`pg_database_size(current_database())`.mapWith(Number),
      database_connections: sql`count(*)`.mapWith(Number),
      database_connection_limit: sql`current_setting('max_connections')::int`.mapWith(Number),
      database_migrations_applied: sql`(select count(*) from metadata.migrations)`.mapWith(Number),
      database_runtime_owned_tables:
        sql`(select count(*) from pg_tables where tableowner=current_user and schemaname not like 'pg_%')`.mapWith(
          Number
        ),
      database_pool_utilization_percent: sql`100.0 * count(*) / current_setting('max_connections')::int`.mapWith(
        Number
      ),
      database_waiting_locks: sql`count(*) filter (where wait_event_type = 'Lock')`.mapWith(Number)
    }).from(sql`pg_stat_activity where backend_type = 'client backend'`)

    return row
  }),
  events: Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number) {
    const rows = yield* backlog(apps, now)

    return {
      events_pending: rows.reduce((total, row) => total + row.pending, 0),
      events_oldest_seconds: rows.reduce((max, row) => Math.max(max, row.seconds), 0),
      ...Object.fromEntries(rows.flatMap(({ subscriber, seconds, pending }) => [
        [subscriber + ".seconds", seconds],
        [subscriber + ".pending", pending]
      ]))
    }
  }),
  storage: Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number) {
    const db = yield* Database
    const rows = yield* db.select({
      app: objects.app,
      storage_objects: count(),
      storage_bytes: sql`coalesce(sum(${objects.bytes}), 0)`.mapWith(Number)
    }).from(objects).where(
      and(
        inArray(objects.app, apps),
        isNull(objects.deletedAt),
        or(isNull(objects.expiresAt), gt(objects.expiresAt, now))
      )
    ).groupBy(objects.app)

    return {
      storage_objects: rows.reduce((sum, row) => sum + row.storage_objects, 0),
      storage_bytes: rows.reduce((sum, row) => sum + row.storage_bytes, 0),
      ...Object.fromEntries(apps.map((app) => [
        app + ".storage_app_bytes",
        rows.find((row) => row.app === app)?.storage_bytes ?? 0
      ]))
    }
  }),
  agents: Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
    const db = yield* Database
    const environment = yield* deployment
    const [row] = yield* db.select({ agents_active: count() }).from(agents).where(and(
      eq(agents.environment, environment),
      inArray(agents.app, apps),
      inArray(agents.status, ["queued", "running", "waiting_children", "waiting_approval"])
    ))

    return row
  }),
  mcp: Effect.fnUntraced(function*(apps: ReadonlyArray<string>, now: number) {
    const db = yield* Database
    const [row] = yield* db.select({ mcp_clients: count() }).from(clients)
      .where(
        and(
          sql`not exists (select 1 from jsonb_array_elements(${clients.scopes}) s where not ((s->>'app') = any(array[${
            sql.join(apps.map((app) => sql`${app}`), sql`,`)
          }]::text[])))`,
          eq(clients.revoked, false),
          gt(clients.expires, now)
        )
      )

    return row
  }),
  notifications: Effect.fnUntraced(function*() {
    const db = yield* Database
    const [row] = yield* db.select({ notifications_pending: count() }).from(notifications)
      .where(inArray(notifications.state, ["pending", "sending"]))

    return row
  }),
  integrations: Effect.fnUntraced(function*(_apps: ReadonlyArray<string>, now: number) {
    const db = yield* Database
    const [row] = yield* db.select({
      credentials_expiring: sql`count(*) filter (where ${connections.state} = 'active'
        and ${connections.expires} <= ${now + 86400000})`.mapWith(Number),
      integrations_reauthorize: sql`count(*) filter (where ${connections.state} = 'reauthorize')`.mapWith(Number)
    }).from(connections)

    return row
  })
}

type Reader = typeof readers[keyof typeof readers]

/**
 * Values for a single host. Financials come from the ledger even if the collector has stopped.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const panels: Record<
  keyof typeof readers,
  (
    apps: ReadonlyArray<string>,
    now: number,
    from: number
  ) => Effect.Effect<Record<string, number>, Effect.Error<ReturnType<Reader>>, Database>
> = readers

/**
 * The slug of each active installation, by its ID. Records an installed app owns carry the ID.
 *
 * @internal
 */
export const activeSlugs = Effect.gen(function*() {
  const db = yield* Database
  const rows = yield* db.select({ id: installations.id, slug: installations.slug }).from(installations)
    .where(eq(installations.status, "active"))

  return new Map<string, string>(rows.map(({ id, slug }) => [id, slug]))
})

// Storage and AI totals scan many rows and change slowly, so they refresh less often than the other panels.
const slowPanels: ReadonlyArray<string> = ["storage", "ai"]
const slowEveryMs = 10 * 60_000

/**
 * Returns the poll to run once a minute from the scheduler. Storage and AI totals refresh every 10 minutes, and the
 * panels run two at a time. Installed apps count beside the configured `apps` and are labeled by their slug. Keep
 * subscriber identifiers out of metric names.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const collect = (apps: ReadonlyArray<string>) => {
  let slowAt = 0

  return Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const labels = new Map<string, string>([...apps.map((app) => [app, app] as const), ...yield* activeSlugs])
    const counted = [...labels.keys()]
    const slow = now - slowAt >= slowEveryMs
    if (slow) slowAt = now

    const due = Object.entries(panels).filter(([panel]) => slow || !slowPanels.includes(panel))

    yield* Effect.validate(due, ([panel, read]) =>
      Effect.gen(function*() {
        const values = yield* read(counted, now, boundary("month", now)).pipe(Effect.timeout("2 seconds"))

        for (const [name, value] of Object.entries(values)) {
          if (!name.includes(".")) {
            yield* Metric.update(Metric.gauge("platform_" + name), value)
            continue
          }

          const label = name.slice(0, name.lastIndexOf("."))
          const measurement = name.slice(name.lastIndexOf(".") + 1)
          const app = labels.get(label)

          if (measurement === "seconds" || measurement === "pending") {
            const metric = measurement === "seconds"
              ? Metric.gauge("platform_subscriber_oldest_seconds")
              : Metric.gauge("platform_subscriber_pending")

            yield* Metric.update(Metric.withAttributes(metric, { subscriber: label }), value)
          } else if (app !== undefined) {
            const metric = Metric.gauge("platform_" + measurement)

            yield* Metric.update(Metric.withAttributes(metric, { app }), value)
          }
        }
      }).pipe(
        Effect.tapError(() =>
          Metric.update(Metric.withAttributes(Metric.counter("platform_gauge_failures_total"), { panel }), 1)
        )
      ), { concurrency: 2, discard: true })

    yield* Metric.update(Metric.gauge("platform_gauges_timestamp_seconds"), now / 1000)
  })
}
