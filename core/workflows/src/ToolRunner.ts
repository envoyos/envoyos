/**
 * Claim durable triggers and advance one step per active run.
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { outbox } from "@envoyos/events/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { authority, reject } from "@envoyos/integrations/Authority"
import { invoke } from "@envoyos/integrations/executions/Invoke"
import { Invocation } from "@envoyos/protocol/Integrations"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { and, asc, eq, gt, inArray, lt, lte, min, notExists, or, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { toolFlows as flows, toolRuns as runs, type toolRunStatuses } from "./Schema.ts"
import { nextTime } from "./ToolFlows.ts"

// Events older than this have committed, because no transaction runs this long. The cursor may pass them.
const settledMs = 5 * 60_000

const enqueue = Effect.fnUntraced(function*(tx: Transaction, now: number) {
  const due = yield* tx.select().from(flows).where(
    and(eq(flows.enabled, true), or(lte(flows.nextAt, now), sql`${flows.trigger}->>'kind' = 'event'`))
  ).for("update", { skipLocked: true })

  for (const flow of due) {
    const { trigger } = flow
    if (trigger.kind === "event") {
      const events = yield* tx.select({ id: outbox.id, occurred: outbox.occurred }).from(outbox).where(and(
        eq(outbox.app, trigger.app),
        eq(outbox.name, trigger.event),
        gt(outbox.occurred, flow.cursor),
        notExists(
          tx.select().from(runs).where(and(eq(runs.flow, flow.id), eq(runs.key, sql`'event.' || ${outbox.id}::text`)))
        )
      )).orderBy(asc(outbox.occurred)).limit(20)
      for (const event of events) {
        yield* tx.insert(runs).values({ flow: flow.id, key: "event." + event.id, updated: now }).onConflictDoNothing()
      }

      // Retention prunes tool runs, so they cannot guard old events. The cursor does, once those events have settled.
      // Events take their time from the database clock, so the horizon does too. A full page may leave later events
      // at its last millisecond, so the cursor stops just before it. An idle flow moves it once per window.
      const horizon = sql<number>`floor(extract(epoch from clock_timestamp()) * 1000)::bigint - ${settledMs}`
      const cursor = events.length === 20 ? sql`least(${horizon}, ${events[19].occurred - 1})` : horizon
      yield* tx.update(flows).set({ cursor: sql`greatest(${flows.cursor}, ${cursor})` }).where(and(
        eq(flows.id, flow.id),
        events.length > 0 ? undefined : lt(flows.cursor, sql`${horizon} - ${settledMs}`)
      ))
    } else {
      yield* tx.insert(runs).values({ flow: flow.id, key: "schedule." + flow.nextAt, updated: now })
        .onConflictDoNothing()

      const nextAt = trigger.kind === "once" ? null : yield* nextTime(trigger, now)
      yield* tx.update(flows).set({ nextAt }).where(eq(flows.id, flow.id))
    }
  }
})

const active: Array<typeof toolRunStatuses[number]> = ["ready", "pending", "running"]

// Infrastructure failures retry on later ticks, but a step that keeps failing this way ends its run.
const stepAttempts = 5

const advance = Effect.fnUntraced(
  function*(
    strikes: Map<string, number>,
    apps: ReadonlyArray<string>,
    flow: typeof flows.$inferSelect,
    run: typeof runs.$inferSelect
  ) {
    const db = yield* Database
    const actor = { apps, owner: flow.owner, trace: run.id, fresh: false }
    const step = flow.steps[run.step]
    const guard = (tx: Transaction) =>
      tx.select().from(flows).where(and(eq(flows.id, flow.id), eq(flows.enabled, true))).for("share").pipe(
        Effect.mapError(() => reject("Unavailable")),
        Effect.flatMap((rows) => rows.length ? Effect.void : reject("Denied"))
      )

    const result = yield* Effect.result(Effect.gen(function*() {
      const credentials = yield* Credentials
      const inputs = yield* db.transaction((tx) => Effect.gen(function*() {
        yield* guard(tx)

        return yield* authority(tx, actor, yield* Clock.currentTimeMillis)(
          credentials.use(
            flow.credential,
            "tool-flow",
            flow.id,
            (value) =>
              Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Invocation)))(Redacted.value(value))
          )
        )
      }))

      const call = yield* invoke(
        actor,
        step.app,
        { ...inputs[run.step], key: "flow." + run.id + "." + run.step },
        "workflow",
        guard
      )

      return call.receipt
    }))

    // The integration decides that a step failed. Infrastructure errors leave the run active for the next tick, until
    // the step has failed that way `stepAttempts` times in a row.
    const failure = result._tag === "Failure" ? result.failure : undefined
    const attempt = (strikes.get(run.id) ?? 0) + 1
    strikes.delete(run.id)
    if (failure && failure._tag !== "IntegrationError" && attempt < stepAttempts) {
      strikes.set(run.id, attempt)
      return yield* Effect.logWarning("Tool flow step will retry", failure).pipe(Effect.annotateLogs({ attempt }))
    }

    const receipt = result._tag === "Success" ? result.success : null
    const done = receipt?.state === "completed"
    const next = done ? run.step + 1 : run.step
    const status = done
      ? next === flow.steps.length ? "completed" : "ready"
      : receipt?.state === "pending" || receipt?.state === "running"
      ? receipt.state
      : "failed"
    const receipts = receipt ? [...run.receipts.slice(0, run.step), receipt.id] : run.receipts
    const reason = status === "failed"
      ? receipt?.reason ?? receipt?.state ?? (failure?._tag === "IntegrationError" ? failure.reason : failure?._tag) ??
        "Unavailable"
      : null

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [current] = yield* tx.select().from(flows).where(eq(flows.id, flow.id)).for("update")
      if (!current?.enabled) return

      const updated = yield* tx.update(runs).set({
        step: next,
        status,
        reason,
        receipts,
        updated: yield* Clock.currentTimeMillis
      }).where(and(eq(runs.id, run.id), eq(runs.step, run.step), eq(runs.status, run.status))).returning()
      if (updated.length && status === "failed" && (flow.onFailure === "pause" || receipt?.state === "unknown")) {
        yield* tx.update(flows).set({ enabled: false }).where(eq(flows.id, flow.id))
      }
    }))
  }
)

const tickPass = Effect.fn("ToolFlows.tick")(function*(strikes: Map<string, number>, apps: ReadonlyArray<string>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => enqueue(tx, now))

  const work = yield* db.select({ flow: flows, run: runs }).from(runs).innerJoin(flows, eq(flows.id, runs.flow)).where(
    and(eq(flows.enabled, true), inArray(runs.status, active))
  ).orderBy(asc(runs.updated)).limit(50)

  for (const { flow, run } of work) {
    const installed = flow.steps.map((step) => step.app).filter(Schema.is(Uuid))
    yield* advance(strikes, [...apps, ...installed], flow, run)
  }

  if (work.length === 50) return Scheduler.Outcome.Worked()

  // Receipts and events wake this task. A ready step left behind failed on infrastructure and retries shortly.
  const [upcoming] = yield* db.select({ next: min(flows.nextAt) }).from(flows).where(eq(flows.enabled, true))
  const [ready] = yield* db.select({ id: runs.id }).from(runs).innerJoin(flows, eq(flows.id, runs.flow))
    .where(and(eq(flows.enabled, true), sql`${runs.status} = 'ready'`)).limit(1)

  return Scheduler.idleUntil(upcoming.next, ready ? now + 5000 : null)
})

/**
 * Resume the same provider key after restarts, concurrent polls and owner approval. A step that fails on
 * infrastructure retries on later passes, and its run fails after 5 such failures in a row. The returned pass keeps
 * those counts, so run the same value on every pass.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = (apps: ReadonlyArray<string>) => tickPass(new Map(), apps)
