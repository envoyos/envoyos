/**
 * Demo records that guests of the reference apps add under their invitation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { guestActive, registeredApp } from "@envoyos/identity/access/Invitations"
import { invitations } from "@envoyos/identity/access/Schema"
import { audit, type Call } from "@envoyos/identity/Contract"
import { Demo } from "@envoyos/protocol/Identity"
import { InvitationTarget } from "@envoyos/protocol/IdentityInvitations"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { and, desc, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import type { DemoStore } from "../identity/DemoRecords.ts"
import { currentGrant } from "../workspace/Providers.ts"
import { demoItems } from "./Schema.ts"

/**
 * Reads the signed-in guest's demo records for one app and, with `message`, adds one when the role is `tester`.
 * Fails with `Forbidden` without a confirmed invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const demoRecords = Effect.fnUntraced(function*(call: Call, body: unknown) {
  const input = yield* Schema.decodeUnknownEffect(Demo, { onExcessProperty: "error" })(body).pipe(
    Effect.mapError(() => new Invalid())
  )
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "guest") return yield* new Forbidden()
  if (!registeredApp(call, input.app)) return yield* new Missing()
  if (!(yield* guestActive(call, call.actor.id))) return yield* new Forbidden()

  const [grant] = yield* call.tx.select().from(invitations).where(currentGrant(input.app, call.actor.id, call.now))
    .orderBy(desc(invitations.expires), invitations.id).limit(1).for("update")
  if (!grant) return yield* new Forbidden()

  const items = yield* call.tx.select({ id: demoItems.id, message: demoItems.message }).from(demoItems)
    .where(eq(demoItems.grant, grant.id)).orderBy(demoItems.id)

  if (input.message !== undefined) {
    if (grant.role !== "tester" || items.length >= 10) return yield* new Forbidden()

    const item = { id: randomUUID(), message: input.message }
    yield* call.tx.insert(demoItems).values({ ...item, grant: grant.id })
    items.push(item)
  }

  return {
    environment: "demo" as const,
    app: input.app,
    role: grant.role,
    items: [{ id: "example", message: "Sample note" }, ...items]
  }
})

/**
 * Deletes the records a demo invitation's guest created. Fails with `Missing` for an unknown invitation and `Invalid`
 * for an installed-app invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resetDemo = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(InvitationTarget)(input)) return yield* new Invalid()

  const [grant] = yield* call.tx.select({ id: invitations.id, app: invitations.app }).from(invitations)
    .where(and(eq(invitations.owner, call.actor.id), eq(invitations.id, input.id))).for("update")
  if (!grant) return yield* new Missing()

  // Only demo invitations keep records here.
  if (!registeredApp(call, grant.app)) return yield* new Invalid({ field: "id" })

  yield* call.tx.delete(demoItems).where(eq(demoItems.grant, grant.id))
  yield* audit(call, "demo.reset", grant.id)
  return { id: grant.id }
})

/**
 * The demo store the fixtures layer provides as `DemoRecords`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const demoStore: DemoStore = {
  read: demoRecords,
  reset: resetDemo,
  visible: (call, grant) =>
    call.tx.select({ id: demoItems.id }).from(demoItems).where(eq(demoItems.grant, grant)).pipe(
      Effect.map((rows) => new Set(rows.map((row) => row.id)))
    )
}
