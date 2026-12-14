/**
 * Per-installation admission, dispatch windows and emergency stops.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Effect } from "effect"

import { conflict, denied, invalid } from "./Jobs.ts"
import { policies, runs } from "./Schema.ts"
import { transition } from "./Transitions.ts"

type Policy = typeof policies.$inferSelect

const defaults = {
  state: "active",
  concurrency: 3,
  capacity: 1000,
  startMinute: 0,
  endMinute: 1440,
  revision: 0
} as const

/** @internal */
export const policy = Effect.fnUntraced(function*(tx: Transaction, app: string) {
  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"jobs:" + app},0))`)
  const [current] = yield* tx.select().from(policies).where(eq(policies.app, app))

  return current ?? { ...defaults, app }
})

/**
 * Resolve explicit and default policies for job-enabled installations.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fn("Workers.policies")(function*() {
  const db = yield* Database
  const rows = yield* db.select({
    id: installations.id,
    name: installations.name,
    slug: installations.slug,
    policy: policies
  })
    .from(installations).leftJoin(policies, eq(policies.app, installations.id))
    .where(
      and(eq(installations.status, "active"), sql`jsonb_array_length(${installations.release}->'manifest'->'jobs') > 0`)
    )
    .orderBy(installations.slug)

  return rows.map(({ id, name, slug, policy }) => ({ ...defaults, app: id, ...policy, name: name ?? slug }))
})

/**
 * A stop fences pending runs even when the owner immediately resumes dispatch.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Workers.change")(function*(actor: string, app: string, input: Omit<Policy, "app">) {
  if (input.startMinute === input.endMinute) return yield* invalid

  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select({ id: installations.id }).from(installations).where(eq(installations.id, app)).for(
      "share"
    )
    if (!row) return yield* denied

    const current = yield* policy(tx, app)
    if (current.revision !== input.revision) return yield* conflict

    const next = { ...input, app, revision: current.revision + 1 }
    yield* tx.insert(policies).values(next).onConflictDoUpdate({ target: policies.app, set: next })

    if (next.state === "stopped") {
      const pending = yield* tx.select().from(runs).where(
        and(eq(runs.app, app), inArray(runs.status, ["waiting_capacity", "running", "retrying", "waiting_approval"]))
      ).for("update")

      for (const run of pending) {
        yield* transition(tx, run, actor, "emergency stop", {
          status: run.status === "running" ? "cancelling" : "cancelled"
        })
      }
    }

    return next
  }))
})
