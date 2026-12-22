/**
 * One idempotent submission creates the parent and its approved children atomically.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { submissionTrace } from "@envoyos/database/TraceContext"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { authority, deployment, type Principal, reject } from "@envoyos/integrations/Authority"
import type { AgentSubmission } from "@envoyos/protocol/Agents"
import { type AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { children, current } from "./Definitions.ts"
import { snapshot } from "./library/Context.ts"
import { isOperation, toolName } from "./Operations.ts"
import { controls, type Definition, runs } from "./Schema.ts"
import { encode, progress } from "./State.ts"
import { authorize, covers } from "./Tools.ts"

/**
 * Persist one tree, including exact skill revisions and immutable per-child budget allocations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const enqueue = Effect.fnUntraced(function*(
  tx: Transaction,
  principal: Principal,
  app: string,
  agent: AgentId,
  input: typeof AgentSubmission.Type,
  source: "manual" | "event" | "schedule"
) {
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  const asPrincipal = authority(tx, principal, now)
  const owner = principal.owner
  const key = sha256Base64Url(JSON.stringify([source, input.key]))
  const hash = sha256Base64Url(JSON.stringify([agent, input]))
  const credentials = yield* Credentials

  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key},0))`)

  const row = yield* current(tx, principal, app, agent, input.revision)
  const grants = input.grants ?? row.policy.grants

  if (!covers(row.policy.grants, grants)) return yield* reject("Denied")

  yield* authorize(tx, principal, app, grants)

  const [control] = yield* tx.select().from(controls).where(eq(controls.owner, owner)).for("share")

  if (!control || control.paused || control.pausedApps.includes(app)) return yield* reject("Denied")

  const [existing] = yield* tx.select().from(runs).where(and(
    eq(runs.owner, owner),
    eq(runs.app, app),
    eq(runs.environment, environment),
    eq(runs.key, key)
  ))

  if (existing) {
    if (existing.digest !== hash) return yield* reject("Conflict")

    return { id: existing.id, status: existing.status }
  }

  const { selected, reserved } = yield* children(tx, principal, app, row.policy, grants)
  const root = AgentRunId.make(randomUUID())
  const deadline = now + row.policy.timeout

  const insert = Effect.fnUntraced(function*(definition: Definition, task: string, position: number) {
    const child = position >= 0
    const id = child ? AgentRunId.make(randomUUID()) : root
    const { policy } = definition
    const permitted = child ? policy.grants : grants

    const { text, revisions } = yield* snapshot(principal, app, definition.id, policy.skills, {
      profile: policy.profile,
      run: id,
      memory: policy.memory ?? false,
      capabilities: permitted.map((item) => isOperation(item) ? toolName(item) : item.operation)
    })

    const payload = yield* encode({ task, context: text, observations: [] })
    const state = yield* asPrincipal(credentials.storeManaged("agent", id, payload))
    const until = Math.min(deadline, now + policy.timeout)
    const waiting = child ? position >= (row.policy.parallelism ?? 1) : selected.length > 0

    const [created] = yield* tx.insert(runs).values({
      originatingSpan: yield* submissionTrace,
      id,
      owner,
      app,
      environment,
      state,
      position,
      epoch: control.epoch,
      key: child ? sha256Base64Url(root + "." + position) : key,
      digest: hash,
      parent: child ? root : null,
      agent: definition.id,
      revision: definition.revision,
      grants: permitted,
      pins: revisions,
      status: waiting ? "waiting_children" : "queued",
      created: now,
      updated: now,
      due: now,
      deadline: until,
      expires: until + Math.min(row.policy.retention, policy.retention),
      budget: child ? policy.maxCost : policy.maxCost - reserved
    }).returning()

    yield* progress(tx, created)

    return created
  })

  const parent = yield* insert(row, input.task, -1)

  yield* Effect.forEach(selected, (child, index) => insert(child, child.task, index))
  yield* asPrincipal(audit("agent.submit", root))

  return { id: root, status: parent.status }
})

/**
 * Owner and app routes use an independent key space from event and schedule triggers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submit = Effect.fn("Agents.submit")(
  function*(principal: Principal, app: string, agent: AgentId, input: typeof AgentSubmission.Type) {
    const db = yield* Database

    return yield* db.transaction((tx) => enqueue(tx, principal, app, agent, input, "manual"))
  }
)
