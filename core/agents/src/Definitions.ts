/**
 * Revision edits, explicit revocation and owner policy checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { definition as event } from "@envoyos/events/Events"
import { audit } from "@envoyos/identity/Contract"
import { authority, deployment, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import type { Configure, Definition } from "@envoyos/protocol/Agents"
import { AgentId } from "@envoyos/sdk/Identifiers"
import { cancelRuns } from "@envoyos/workflows/Installed"
import { preview } from "@envoyos/workflows/scheduling/Recurrence"
import { and, eq, inArray, isNotNull } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { controls, definitions, runs } from "./Schema.ts"
import { active } from "./State.ts"
import { authorize, covers, type Grant } from "./Tools.ts"

/**
 * Lock the approved revision before materializing a child run.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const current = Effect.fnUntraced(
  function*(tx: Transaction, principal: Principal, app: string, id: AgentId, revision: number) {
    const environment = yield* deployment
    const [row] = yield* tx.select().from(definitions).where(and(
      eq(definitions.id, id),
      eq(definitions.revision, revision),
      eq(definitions.app, app),
      eq(definitions.owner, principal.owner),
      eq(definitions.active, true),
      eq(definitions.environment, environment)
    )).for("share")

    if (!row || !principal.apps.includes(app)) return yield* reject("Denied")

    return row
  }
)

/**
 * Child definitions cannot expand permissions, change privacy, or recursively delegate.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const children = Effect.fnUntraced(function*(
  tx: Transaction,
  principal: Principal,
  app: string,
  policy: typeof Definition.Type,
  grants: ReadonlyArray<Grant>
) {
  const selected = yield* Effect.forEach(policy.children ?? [], (child) => Effect.gen(function*() {
    const row = yield* current(tx, principal, app, child.agent, child.revision)

    if (
      row.policy.children?.length || row.policy.privacy !== policy.privacy ||
      row.policy.memory && !policy.memory || !covers(grants, row.policy.grants)
    ) {
      return yield* reject("Denied")
    }

    return { ...row, task: child.task }
  }))
  const reserved = selected.reduce((total, child) => total + child.policy.maxCost, 0)

  if (reserved > policy.maxCost) return yield* reject("Limited")

  return { selected, reserved }
})

/**
 * A revision change invalidates outstanding grants without modifying historical instructions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const save = Effect.fn("Agents.save")(function*(principal: Principal, request: typeof Configure.Type) {
  yield* fresh(principal)

  const { app, definition: policy, previous } = request
  const db = yield* Database
  const environment = yield* deployment

  if (policy.privacy === "restricted" || policy.memory && policy.privacy !== "private") return yield* reject("Denied")

  if (Boolean(policy.schedule || policy.event) !== Boolean(policy.automaticTask)) return yield* reject("Invalid")

  if (
    policy.event &&
    (!event(policy.event, 1) || !/^(storage|fixture|application|webhook|workflow\.report|sync)\./.test(policy.event))
  ) {
    return yield* reject("Invalid")
  }

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const next = policy.schedule ? (yield* preview(policy.schedule, now))[0] : null

    yield* authorize(tx, principal, app, policy.grants)
    yield* children(tx, principal, app, policy, policy.grants)
    yield* tx.insert(controls).values({ owner: principal.owner }).onConflictDoNothing()

    if (previous) {
      const [edited] = yield* tx.update(definitions).set({ active: false }).where(and(
        eq(definitions.owner, principal.owner),
        eq(definitions.environment, environment),
        eq(definitions.app, app),
        eq(definitions.id, previous.id),
        eq(definitions.revision, previous.revision),
        eq(definitions.active, true)
      )).returning()

      if (!edited) return yield* reject("Conflict")
    }

    const [row] = yield* tx.insert(definitions).values({
      owner: principal.owner,
      app,
      environment,
      policy,
      active: true,
      id: previous?.id ?? AgentId.make(randomUUID()),
      revision: (previous?.revision ?? 0) + 1,
      created: now,
      next,
      eventAfter: policy.event ? now : null
    }).returning()

    yield* asPrincipal(audit("agent.save", row.id))

    return { id: row.id, app, revision: row.revision, name: policy.name }
  }))
})

/**
 * Disabling an agent cancels its authority even after an owner approved a write, and cancels the provider runs its
 * runs are waiting on.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Agents.revoke")(function*(principal: Principal, id: AgentId, revision: number) {
  yield* fresh(principal)

  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.update(definitions).set({ active: false }).where(and(
      eq(definitions.id, id),
      eq(definitions.owner, principal.owner),
      eq(definitions.active, true),
      eq(definitions.revision, revision),
      eq(definitions.environment, environment)
    )).returning()

    if (!row) return yield* reject("Conflict")

    const waiting = yield* tx.select({ call: runs.call }).from(runs).where(and(
      eq(runs.agent, id),
      eq(runs.revision, revision),
      inArray(runs.status, active),
      isNotNull(runs.call)
    ))
    yield* cancelRuns(tx, waiting.flatMap((item) => item.call ? [item.call] : []), principal.owner)
    yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("agent.revoke", id))

    return { id, revision, active: false }
  }))
})
