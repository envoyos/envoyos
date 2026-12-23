/**
 * Owner-controlled sequences of reviewed tool calls.
 * @stability unstable
 * @since 0.0.1
 */

import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { authority, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import { resolve } from "@envoyos/integrations/Bindings"
import { background } from "@envoyos/integrations/Policy"
import { executions } from "@envoyos/integrations/Schema"
import { type ControlFlow, Invocation, type SaveFlow } from "@envoyos/protocol/Integrations"
import { ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { preview } from "./scheduling/Recurrence.ts"
import { toolFlows, toolRuns } from "./Schema.ts"

type Trigger = typeof SaveFlow.Type.trigger

/**
 * The next run time of a flow trigger, or `null` for event and manual triggers. Intervals under a minute are invalid.
 * @internal
 */
export const nextTime = Effect.fnUntraced(function*(trigger: Trigger, now: number) {
  if (trigger.kind === "event" || trigger.kind === "manual") return null
  if (trigger.kind === "interval" && trigger.everyMs < 60000) return yield* reject("Invalid")
  return (yield* preview(trigger, now).pipe(Effect.mapError(() => reject("Invalid"))))[0]
})

const read = Effect.fnUntraced(function*(tx: Transaction, actor: Principal, id: string) {
  if (!Schema.is(ReceiptId)(id)) return yield* reject("Missing")
  const now = yield* Clock.currentTimeMillis
  const asPrincipal = authority(tx, actor, now)
  const credentials = yield* Credentials
  const [row] = yield* tx.select({ app: executions.app, secret: vault.id }).from(executions).innerJoin(
    vault,
    and(
      eq(vault.owner, actor.owner),
      eq(vault.service, "tool-input"),
      eq(vault.purpose, id),
      gt(vault.createdAt, now - 86400000)
    )
  ).where(
    and(
      eq(executions.id, id),
      eq(executions.owner, actor.owner),
      eq(executions.source, "owner"),
      eq(executions.state, "completed")
    )
  )
  if (!row) return yield* reject("Missing")
  const request = yield* asPrincipal(
    credentials.use(
      row.secret,
      "tool-input",
      id,
      (value) => Schema.decodeUnknownEffect(Schema.fromJsonString(Invocation))(Redacted.value(value))
    )
  )
  const { binding, account } = yield* resolve(tx, actor, row.app, request.binding, request.revision, request.operation)
  yield* background(tx, binding)
  return { app: row.app, account: account.label, target: binding.target, request }
})

/**
 * Open an eligible input for review before granting background access. A stale session fails with `Reauthorize`,
 * which keeps the owner signed in, because the Console reads this while the owner builds a flow.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("ToolFlows.inspect")(function*(actor: Principal, id: string) {
  if (!actor.fresh) return yield* reject("Reauthorize")

  const db = yield* Database
  return yield* db.transaction((tx) => read(tx, actor, id))
})

/**
 * Copy only successful owner calls into an encrypted sequence.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const save = Effect.fn("ToolFlows.save")(function*(actor: Principal, input: typeof SaveFlow.Type) {
  yield* fresh(actor)
  const { trigger, id } = input
  if (
    !input.background ||
    trigger.kind === "event" &&
      (trigger.event === "webhook.received" ? trigger.app !== "system" : !actor.apps.includes(trigger.app))
  ) return yield* reject("Denied")
  const db = yield* Database
  const credentials = yield* Credentials
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, actor, now)
    const nextAt = yield* nextTime(trigger, now)
    const calls = yield* Effect.forEach(input.receipts, (receipt) => read(tx, actor, receipt))
    const serialized = JSON.stringify(calls.map((c) => c.request))
    if (serialized.length > 262144) return yield* reject("Invalid")
    const credential = yield* asPrincipal(credentials.store("tool-flow", id, Redacted.make(serialized)))
    yield* tx.insert(toolFlows).values({
      id,
      owner: actor.owner,
      name: input.name,
      credential,
      enabled: true,
      since: now,
      cursor: now,
      trigger,
      onFailure: input.onFailure,
      nextAt,
      steps: calls.map(({ app, account, target, request }) => ({ app, account, target, operation: request.operation }))
    })
    yield* asPrincipal(audit("flow.grant", id))
    return { id }
  }))
})

/**
 * Manual dispatch, suspension, renewal and permanent removal of sealed inputs.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const control = Effect.fn("ToolFlows.control")(
  function*(actor: Principal, { action, key, id }: typeof ControlFlow.Type) {
    yield* fresh(actor)
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [flow] = yield* tx.select().from(toolFlows).where(
        and(eq(toolFlows.owner, actor.owner), eq(toolFlows.id, id))
      ).for("update")
      if (!flow) return yield* reject("Missing")
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, actor, now)
      if (action === "delete") {
        yield* tx.delete(toolFlows).where(eq(toolFlows.id, id))
        yield* tx.delete(vault).where(and(eq(vault.id, flow.credential), eq(vault.owner, actor.owner)))
      } else if (action === "run") {
        if (!flow.enabled) return yield* reject("Denied")
        yield* tx.insert(toolRuns).values({ flow: id, key: "manual." + key, updated: now }).onConflictDoNothing()
      } else {
        const enabled = action === "enable"
        yield* tx.update(toolFlows).set({
          enabled,
          since: now,
          cursor: now,
          nextAt: enabled ? yield* nextTime(flow.trigger, now) : null
        }).where(eq(toolFlows.id, id))
      }
      yield* asPrincipal(audit("flow." + action, id))
      return { id }
    }))
  }
)

/**
 * Return the latest ten runs per automation without opening the vault.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fn("ToolFlows.list")(function*(actor: Principal) {
  const db = yield* Database
  const flows = yield* db.select().from(toolFlows).where(eq(toolFlows.owner, actor.owner)).orderBy(
    desc(toolFlows.since)
  )
  return yield* Effect.forEach(flows, (flow) => Effect.gen(function*() {
    const runs = yield* db.select().from(toolRuns).where(eq(toolRuns.flow, flow.id)).orderBy(desc(toolRuns.updated))
      .limit(10)
    const { id, name, enabled, trigger, nextAt, onFailure, steps } = flow
    return { id, name, enabled, trigger, nextAt, onFailure, steps, runs }
  }))
})
