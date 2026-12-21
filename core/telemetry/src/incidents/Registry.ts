/**
 * Read incidents and persist audited owner actions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { context, deployment, type Principal, reject } from "@envoyos/integrations/Authority"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import { and, desc, eq, isNull, lte, or } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { incidents, notes } from "./Schema.ts"

const publicFields = (
  { id, rule, app, severity, started, detected, acknowledged, resolved, silencedUntil }: typeof incidents.$inferSelect
) => ({ id, rule, app, severity, started, detected, acknowledged, resolved, silencedUntil })

/**
 * Return the latest incidents or only unresolved alerts outside their silence window.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Incidents.list")(function*(active = false) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  const rows = yield* db.select().from(incidents).where(and(
    eq(incidents.environment, environment),
    active
      ? and(isNull(incidents.resolved), or(isNull(incidents.silencedUntil), lte(incidents.silencedUntil, now)))
      : undefined
  )).orderBy(desc(incidents.started), desc(incidents.id)).limit(100)

  return rows.map(publicFields)
})

/**
 * Include only the latest hundred notes for a single incident.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fn("Incidents.inspect")(function*(id: string) {
  const db = yield* Database
  const environment = yield* deployment
  const [row] = yield* db.select().from(incidents).where(
    and(eq(incidents.id, id), eq(incidents.environment, environment))
  )

  if (!row) return yield* reject("Missing")

  const history = yield* db.select({ id: notes.id, at: notes.at, body: notes.body }).from(notes)
    .where(eq(notes.incident, id)).orderBy(desc(notes.at), desc(notes.id)).limit(100)

  return { incident: publicFields(row), notes: history }
})

type Action = { kind: "acknowledge" | "resolve" } | { kind: "note"; body: string } | {
  kind: "silence"
  minutes: number
}

/**
 * Serialize operator decisions. Repeating a transition preserves the original time. An owner
 * whose last verification is not recent fails `FreshSignInRequired`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Incidents.change")(function*(actor: Principal, id: string, action: Action) {
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, actor)
    const [row] = yield* tx.select().from(incidents).where(and(
      eq(incidents.id, id),
      eq(incidents.environment, environment)
    )).for("update")

    if (!row) return yield* reject("Missing")

    if (action.kind === "note") {
      if (!Schema.is(Telemetry.note)(action.body)) return yield* reject("Invalid")

      yield* tx.insert(notes).values({ incident: id, at: call.now, body: action.body })
      yield* audit(call, "incident.note", id)

      return publicFields(row)
    }

    if (row.resolved !== null) {
      if (action.kind === "resolve") return publicFields(row)

      return yield* reject("Conflict")
    }

    if (action.kind === "acknowledge" && row.acknowledged !== null) return publicFields(row)
    if (action.kind === "silence" && !Schema.is(Telemetry.silence)(action.minutes)) return yield* reject("Invalid")

    const update = action.kind === "silence"
      ? { silencedUntil: action.minutes ? call.now + action.minutes * 60000 : null }
      : action.kind === "resolve"
      ? { resolved: call.now }
      : { acknowledged: call.now }

    const [saved] = yield* tx.update(incidents).set(update).where(eq(incidents.id, id)).returning()

    yield* audit(call, "incident." + action.kind, id)

    return publicFields(saved)
  }))
})
