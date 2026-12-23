/**
 * Credentials a restore left suspended, and the owner's reviewed resume of one service at a time.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { ResumableService } from "@envoyos/protocol/Recovery"
import { Conflict, Forbidden, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { and, count, eq, inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { audit, CurrentActor } from "./Contract.ts"
import type { VaultService } from "./Credentials.ts"
import { vault } from "./Schema.ts"

// A renamed or removed vault service fails to compile here before the bulk resume can name it.
const services = ResumableService.literals satisfies ReadonlyArray<VaultService>

const owner = Effect.gen(function*() {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  return actor.id
})

/**
 * The owner's suspended records in each resumable service that has any. Services with a dedicated way back are not
 * listed.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const suspendedServices = Effect.fnUntraced(function*() {
  const id = yield* owner
  const tx = yield* CurrentTransaction

  const rows = yield* tx.select({ service: vault.service, suspended: count() }).from(vault).where(and(
    eq(vault.owner, id),
    eq(vault.suspended, true),
    inArray(vault.service, services)
  )).groupBy(vault.service).orderBy(vault.service)

  const resumable = Schema.is(ResumableService)

  return rows.flatMap((row) => resumable(row.service) ? [{ service: row.service, suspended: row.suspended }] : [])
})

/**
 * Resume every suspended record of `service` for the owner, after the owner reviewed `reviewed` of them. The rows are
 * locked first, so a concurrent suspension waits. Fails `FreshSignInRequired` for an owner who is not fresh, `Missing`
 * when none is suspended and `Conflict` when the count differs from the review, changing nothing in each case. Records
 * one audit event for the service.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resumeService = Effect.fnUntraced(function*(service: typeof ResumableService.Type, reviewed: number) {
  const id = yield* owner
  if (!(yield* CurrentActor)?.fresh) return yield* new FreshSignInRequired()
  const tx = yield* CurrentTransaction
  const where = and(eq(vault.owner, id), eq(vault.service, service), eq(vault.suspended, true))

  const locked = yield* tx.select({ id: vault.id }).from(vault).where(where).for("update")
  if (locked.length === 0) return yield* new Missing()
  if (locked.length !== reviewed) return yield* new Conflict()

  yield* tx.update(vault).set({ suspended: false }).where(where)
  yield* audit("credential.resume-service", service)

  return { service, resumed: locked.length }
})
