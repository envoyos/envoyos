/**
 * Machine enrollment, capacity limits and live device authorization.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { devices } from "@envoyos/identity/access/Schema"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import type { Capability } from "@envoyos/sdk/Capability"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import type { DeviceId } from "@envoyos/sdk/Identifiers"
import { leaseMs } from "@envoyos/sdk/Jobs"
import { and, desc, eq, gt } from "drizzle-orm"
import { Effect } from "effect"

import { attempts, runs } from "../Schema.ts"
import { machines } from "./Schema.ts"

export { leaseMs }

const current = Effect.fnUntraced(function*(id: DeviceId) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const [device] = yield* tx.select().from(devices).where(and(
    eq(devices.owner, actor.id),
    eq(devices.kind, "worker"),
    eq(devices.id, id),
    eq(devices.revoked, false)
  )).for("update")
  if (!device) return yield* new Missing()

  return device
})

/**
 * Shows approved and pending workloads without returning credentials. `app` narrows the list to one app's machines.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fnUntraced(function*(id?: DeviceId, app?: string) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()

  const rows = yield* tx.select({
    id: devices.id,
    label: devices.label,
    app: devices.app,
    expires: devices.expires,
    revoked: devices.revoked,
    heartbeat: machines.heartbeat,
    capacity: machines.capacity,
    capabilities: machines.capabilities,
    draining: machines.draining,
    advertised: machines.advertised
  }).from(devices).leftJoin(machines, eq(devices.id, machines.id)).where(and(
    eq(devices.kind, "worker"),
    eq(devices.owner, actor.id),
    id ? eq(devices.id, id) : undefined,
    app ? eq(devices.app, app) : undefined
  )).orderBy(devices.label, devices.id)

  if (id && !rows.length) return yield* new Missing()

  return rows.map((row) => ({
    ...row,
    capacity: row.capacity ?? 0,
    advertised: row.advertised ?? 0,
    capabilities: row.capabilities ?? [],
    draining: row.draining ?? false,
    online: !row.revoked && apps.includes(row.app) && (row.expires ?? 0) > now &&
      row.heartbeat !== null && row.heartbeat + leaseMs > now
  }))
})

/**
 * Return the latest 30 attempts for this owner's worker, without job inputs or outputs.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Machines.inspect")(function*(id: DeviceId) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()

  const [machine] = yield* list(id)
  if (!machine) return yield* new Missing()

  const history = yield* tx.select({
    run: attempts.run,
    job: runs.job,
    generation: attempts.generation,
    started: attempts.started,
    finished: attempts.finished,
    outcome: attempts.outcome,
    lease: attempts.lease
  }).from(attempts).innerJoin(runs, eq(runs.id, attempts.run)).where(and(
    eq(attempts.machine, id),
    eq(runs.principal, actor.id),
    eq(runs.app, machine.app)
  )).orderBy(desc(attempts.started), desc(attempts.run), desc(attempts.generation)).limit(30)

  return {
    ...machine,
    attempts: history.map(({ lease, ...attempt }) => ({
      ...attempt,
      active: attempt.finished === null && lease !== null && lease > now
    }))
  }
})

/**
 * Grants explicit workload capabilities and an upper bound on concurrent work. Machines run only `image.checksum`
 * today, so any other capability, or a capacity outside 1 to 8, fails `Invalid`.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const configure = Effect.fnUntraced(
  function*(id: DeviceId, capabilities: ReadonlyArray<Capability>, capacity: number) {
    const tx = yield* CurrentTransaction
    const { apps } = yield* RequestContext

    const device = yield* current(id)
    if (!apps.includes(device.app)) return yield* new Forbidden()
    if (
      !Number.isInteger(capacity) || capacity < 1 || capacity > 8 || capabilities.length > 1 ||
      capabilities.some((cap) => cap !== "image.checksum")
    ) return yield* new Invalid()

    const values = { capacity, capabilities: [...capabilities] }
    yield* tx.insert(machines).values({ id, ...values }).onConflictDoUpdate({ target: machines.id, set: values })
    yield* audit("machine.configure", id)
    return { id }
  }
)

/**
 * Suspends or resumes new assignments without interrupting active leases.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const drain = Effect.fnUntraced(function*(id: DeviceId, draining: boolean) {
  const tx = yield* CurrentTransaction

  yield* current(id)
  yield* tx.insert(machines).values({ id, draining }).onConflictDoUpdate({
    target: machines.id,
    set: { draining }
  })
  yield* audit(draining ? "machine.drain" : "machine.resume", id)
  return { id }
})

/**
 * Invalidates the underlying paired device token.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const revoke = Effect.fnUntraced(function*(id: DeviceId) {
  yield* current(id)
  yield* deviceAccess("revoke", { id })
  return { id }
})

const authenticate = Effect.fnUntraced(function*(token: string) {
  const tx = yield* CurrentTransaction
  const { now, apps } = yield* RequestContext

  const [device] = yield* tx.select().from(devices).where(and(
    eq(devices.kind, "worker"),
    eq(devices.tokenDigest, sha256Base64Url(token)),
    eq(devices.revoked, false),
    gt(devices.expires, now)
  )).for("update")
  if (!device?.owner || !apps.includes(device.app) || !device.actions.includes("execute")) {
    return yield* new Unauthorized()
  }

  return { id: device.id, owner: device.owner, app: device.app }
})

/**
 * Records current availability without expanding owner permissions.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const heartbeat = Effect.fnUntraced(function*(token: string, capacity: number) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const { id } = yield* authenticate(token)
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 8) return yield* new Invalid()

  const values = { advertised: capacity, heartbeat: now }
  const [machine] = yield* tx.insert(machines).values({ id, ...values })
    .onConflictDoUpdate({ target: machines.id, set: values }).returning()
  return {
    id,
    draining: machine.draining,
    capacity: machine.capabilities.includes("image.checksum")
      ? Math.min(machine.capacity, capacity) :
      0
  }
})

/**
 * Requires a live device and a recent heartbeat in the paired application.
 *
 * @stability unstable
 * @category authorization
 * @since 0.0.1
 */
export const eligible = Effect.fnUntraced(function*(token: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const device = yield* authenticate(token)
  const [machine] = yield* tx.select().from(machines).where(eq(machines.id, device.id))
  // A machine must announce itself before it may take or report work.
  if (!machine || machine.heartbeat === null || machine.heartbeat + leaseMs <= now) {
    return yield* new Unauthorized()
  }

  return {
    ...device,
    draining: machine.draining,
    capacity: machine.capabilities.includes("image.checksum")
      ? Math.min(machine.capacity, machine.advertised) :
      0
  }
})

/**
 * Reports approved capacity without renewing the machine heartbeat.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const status = Effect.fnUntraced(function*(token: string) {
  const tx = yield* CurrentTransaction

  const { id } = yield* authenticate(token)
  const [machine] = yield* tx.select().from(machines).where(eq(machines.id, id))
  return {
    id,
    draining: machine?.draining ?? false,
    capacity: machine?.capabilities.includes("image.checksum") ? machine.capacity : 0
  }
})
