/**
 * Checkpoint authority, encrypted state and safe progress references.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { Credentials } from "@envoyos/identity/Credentials"
import { authority, type Principal, reject } from "@envoyos/integrations/Authority"
import { Invocation } from "@envoyos/protocol/Integrations"
import { and, eq, gt, isNull, or, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { memories } from "./library/Schema.ts"
import { Call } from "./Operations.ts"
import { controls, definitions, type Run, runs } from "./Schema.ts"
import { authorize } from "./Tools.ts"

const checkpoint = Schema.fromJsonString(Schema.Struct({
  task: Schema.String,
  profile: Schema.optionalKey(Schema.String),
  revision: Schema.optionalKey(Schema.Int),
  context: Schema.String,
  observations: Schema.Array(Schema.String),
  pending: Schema.optionalKey(Schema.Union([Invocation, Call])),
  answer: Schema.optionalKey(Schema.String),
  retries: Schema.optionalKey(Schema.Int)
}))

/**
 * Tool arguments and results stay inside the encrypted checkpoint.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Checkpoint = typeof checkpoint.Type

/**
 * States eligible for cancellation or timeout.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const active = ["queued", "waiting_children", "running", "waiting_approval"] as const

/**
 * Check current definition, owner kill switch and all delegated grants before any effect.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
const verify = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Run, joined = false) {
  const [current] = yield* tx.select({ policy: definitions.policy }).from(definitions)
    .innerJoin(controls, eq(controls.owner, definitions.owner))
    .where(and(
      eq(definitions.id, row.agent),
      eq(definitions.revision, row.revision),
      eq(definitions.environment, row.environment),
      eq(definitions.owner, principal.owner),
      eq(definitions.app, row.app),
      eq(definitions.active, true),
      eq(controls.epoch, row.epoch),
      eq(controls.paused, false),
      sql`not (${row.app} = any(${controls.pausedApps}))`
    )).for("share")

  if (!current || row.owner !== principal.owner || !row.state || row.expires <= (yield* Clock.currentTimeMillis)) {
    return yield* reject("Denied")
  }

  yield* authorize(tx, principal, row.app, row.grants)

  const now = yield* Clock.currentTimeMillis

  for (const [key, revision] of Object.entries(row.pins)) {
    if (!key.startsWith("memory:")) continue

    const [memory] = yield* tx.select({ id: memories.id }).from(memories).where(and(
      eq(memories.id, key.slice(7)),
      eq(memories.revision, revision),
      eq(memories.owner, principal.owner),
      eq(memories.confirmed, true),
      eq(memories.environment, row.environment),
      or(isNull(memories.expires), gt(memories.expires, now))
    )).for("share")

    if (!memory) return yield* reject("Denied")
  }

  if (row.parent && !joined) {
    const [parent] = yield* tx.select().from(runs).where(eq(runs.id, row.parent)).for("share")

    if (
      !parent || parent.status !== "waiting_children" || parent.deadline <= now
    ) {
      return yield* reject("Denied")
    }

    const [allowed] = yield* tx.select({ id: definitions.id }).from(definitions).where(and(
      eq(definitions.id, parent.agent),
      eq(definitions.revision, parent.revision),
      eq(definitions.active, true)
    )).for("share")

    if (!allowed) return yield* reject("Denied")
  }

  return current.policy
})

/**
 * A joined answer inherits the access and retention constraints of every contributing child.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const policy = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Run) {
  const definition = yield* verify(tx, principal, row)

  if (definition.children?.length && row.status !== "waiting_children") {
    const children = yield* tx.select().from(runs).where(eq(runs.parent, row.id))

    if (children.length !== definition.children.length) return yield* reject("Denied")

    for (const child of children) {
      if (child.status !== "completed") return yield* reject("Denied")

      yield* verify(tx, principal, child, true)
    }
  }

  return definition
})

/**
 * A state handle is usable only by its original owner and run.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const read = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Run) {
  if (!row.state) return yield* reject("Missing")

  const credentials = yield* Credentials

  return yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
    credentials.use(row.state, "agent", row.id, (raw) => Schema.decodeUnknownEffect(checkpoint)(Redacted.value(raw)))
  )
})

/**
 * Persist private state under a fixed byte ceiling.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const encode = (state: Checkpoint) => {
  const value = JSON.stringify(state)

  return Buffer.byteLength(value) > 1048576 ? Effect.fail(reject("Limited")) : Effect.succeed(Redacted.make(value))
}

/**
 * Publish only an opaque ID. Consumers fetch the current view under their own authority.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const progress = (tx: Transaction, row: Run) =>
  publish(tx, { name: "agent.run.updated", app: row.app, id: row.id })
