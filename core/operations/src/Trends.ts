/**
 * A day of server readings kept in memory, so the overview draws its charts on the first visit.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { objects } from "@envoyos/storage/uploads/Schema"
import { runs } from "@envoyos/workflows/Schema"
import { and, count, gt, inArray, isNull, lte, or, sql } from "drizzle-orm"
import { Clock, Context, Effect, Layer, Metric, Schedule } from "effect"
import { cpus, totalmem } from "node:os"
import { availableMemory } from "node:process"

import { interval } from "./Query.ts"

type Name = typeof Telemetry.TrendName.Type
type Values = Partial<Record<Name, number>>

interface Sample {
  readonly at: number
  readonly values: Values
}

interface Counters {
  readonly requests: number
  readonly errors: number
  readonly latency: ReadonlyMap<number, number>
  readonly busy: number
  readonly total: number
}

const everyMs = 15_000
const keepMs = 86_400_000
const buckets = 60

// Counted over an interval, so buckets add up. Every other reading is a level, so buckets average it.
const counted: ReadonlyArray<string> = ["requests", "errors"] satisfies ReadonlyArray<Name>

const readCounters = Effect.gen(function*() {
  const latency = new Map<number, number>()
  let requests = 0
  let errors = 0

  for (const row of yield* Metric.snapshot) {
    if (row.type === "Counter" && row.id === "platform_http_requests_total") {
      requests += Number(row.state.count)
      if (row.attributes?.status === "5xx") errors += Number(row.state.count)
    }

    if (row.type === "Histogram" && row.id === "platform_http_duration_seconds") {
      for (const [upper, count] of row.state.buckets) latency.set(upper, (latency.get(upper) ?? 0) + count)
    }
  }

  let busy = 0
  let total = 0

  for (const { times } of cpus()) {
    const spent = times.user + times.nice + times.sys + times.irq
    busy += spent
    total += spent + times.idle
  }

  return { requests, errors, latency, busy, total } satisfies Counters
})

/**
 * The 95th percentile in milliseconds of the requests between two reads of cumulative histogram buckets, or
 * `undefined` when none finished in between.
 *
 * @internal
 */
export const latencyBetween = (before: ReadonlyMap<number, number>, after: ReadonlyMap<number, number>) => {
  const counts = [...after].filter(([upper]) => Number.isFinite(upper)).sort(([left], [right]) => left - right)
    .map(([upper, count]) => [upper, count - (before.get(upper) ?? 0)] as const)
  const target = 0.95 * Math.max(0, ...counts.map(([, count]) => count))
  let lower = 0
  let previous = 0

  if (target === 0) return undefined

  for (const [upper, count] of counts) {
    if (count >= target) return 1000 * (lower + (upper - lower) * (target - previous) / (count - previous))
    lower = upper
    previous = count
  }

  return undefined
}

/**
 * Puts samples into equal steps of the window. A step with no sample is `null`.
 *
 * @internal
 */
export const summarize = (
  samples: ReadonlyArray<Sample>,
  from: number,
  to: number
): Omit<typeof Telemetry.Trends.Type, "memoryTotal"> => {
  const step = Math.max(everyMs, (to - from) / buckets)
  const length = Math.round((to - from) / step)
  const series: Partial<Record<Name, Array<number | null>>> = {}
  const latest: Values = {}
  const seen: Partial<Record<Name, Array<number>>> = {}

  for (const { at, values } of samples) {
    if (at < from || at > to) continue

    const index = Math.min(length - 1, Math.floor((at - from) / step))

    for (const [key, value] of Object.entries(values)) {
      const name = key as Name
      const points = series[name] ??= Array.from({ length }, () => null)
      const counts = seen[name] ??= Array.from({ length }, () => 0)
      const total = points[index] ?? 0
      const count = counts[index]

      points[index] = counted.includes(name) ? total + value : (total * count + value) / (count + 1)
      counts[index] = count + 1
      latest[name] = counted.includes(name) ? (latest[name] ?? 0) + value : value
    }
  }

  return { from, to, series, latest }
}

/**
 * Samples the server every 15 seconds and keeps one day. A restart starts over.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Trends extends Context.Service<Trends, {
  /** Up to 60 steps per reading that end now. Requests and errors are totals per step, other readings averages. */
  readonly read: (window?: typeof Telemetry.TimeWindow.Type) => Effect.Effect<typeof Telemetry.Trends.Type>
}>()("@envoyos/operations/Trends") {
  static readonly layer: Layer.Layer<Trends, never, Database> = Layer.effect(
    Trends,
    Effect.gen(function*() {
      const db = yield* Database
      const samples: Array<Sample> = []
      const levels: Values = {}
      let before = yield* readCounters
      let turn = 0

      // These cost a query and change slowly, so they refresh once a minute and storage every ten.
      const refresh = Effect.fnUntraced(function*(now: number) {
        const [current] = yield* db.select({
          waiting: count(),
          bytes: sql`pg_database_size(current_database())`.mapWith(Number)
        }).from(runs).where(and(
          inArray(runs.status, ["queued", "retrying", "waiting_capacity", "dispatching"]),
          gt(runs.deadline, now),
          lte(runs.due, now)
        ))

        levels.database_bytes = current.bytes
        levels.jobs_waiting = current.waiting

        if (turn % 40 !== 0) return

        const [stored] = yield* db.select({ bytes: sql`coalesce(sum(${objects.bytes}), 0)`.mapWith(Number) })
          .from(objects).where(
            and(isNull(objects.deletedAt), or(isNull(objects.expiresAt), gt(objects.expiresAt, now)))
          )

        levels.storage_bytes = stored.bytes
      }, Effect.timeout("5 seconds"))

      const sample = Effect.gen(function*() {
        const now = yield* Clock.currentTimeMillis

        if (turn % 4 === 0) {
          yield* refresh(now).pipe(
            Effect.catch((error) => Effect.logWarning("Overview readings unavailable", error))
          )
        }
        turn += 1

        const after = yield* readCounters
        const latency = latencyBetween(before.latency, after.latency)
        const elapsed = after.total - before.total

        samples.push({
          at: now,
          values: {
            ...levels,
            requests: after.requests - before.requests,
            errors: after.errors - before.errors,
            memory_bytes: totalmem() - availableMemory(),
            ...latency === undefined ? {} : { latency_ms: latency },
            ...elapsed > 0 ? { cpu_percent: 100 * (after.busy - before.busy) / elapsed } : {}
          }
        })
        before = after

        while (samples[0].at < now - keepMs) samples.shift()
      })

      // The samples run all day, so tracing them would only fill the export.
      yield* sample.pipe(
        Effect.repeat(Schedule.spaced(everyMs)),
        Effect.withTracerEnabled(false),
        Effect.forkScoped
      )

      return {
        read: Effect.fnUntraced(function*(window = "1h") {
          const { from, to } = yield* interval(window)

          return { ...summarize(samples, from, to), memoryTotal: totalmem() }
        })
      }
    })
  )
}
