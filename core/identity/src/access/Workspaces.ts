/**
 * Authority for installed workspaces. A claim alone never creates a grant.
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { type OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, like, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { audit, type Call } from "../Contract.ts"
import { families, flows } from "../Schema.ts"
import { guests, invitations, workspaceGrants } from "./Schema.ts"

const Actions = Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(64))
const Narrow = Schema.Struct({ id: Uuid, actions: Actions, revision: Schema.Int })
const Recipient = Schema.Struct({ guestId: Uuid })
const read = (action: string) => /\.(read|list)$/.test(action)

type App = NonNullable<Call["installed"]>[number]

/** @internal */
export const permits = (app: App, role: string, actions: ReadonlyArray<string>) => {
  const access = app.release?.manifest.access
  return !!access && (role === "reader" || role === "contributor" || (role === "tester" && access.tester)) &&
    actions.some(read) && new Set(actions).size === actions.length &&
    actions.every((action) =>
      access.actions.includes(action) && app.grants.includes(action) && (role !== "reader" || read(action))
    )
}

// Existing app sessions are pinned to a grant. Clear outstanding sign-in codes before switching workspaces.
const disconnect = Effect.fnUntraced(function*(call: Call, guest: string, app: string) {
  const ids = call.tx.select({ id: families.id }).from(families).where(
    and(eq(families.kind, "guest"), eq(families.subject, guest))
  )
  const key = "installed:" + app + ":%"
  yield* call.tx.delete(flows).where(and(inArray(flows.family, ids), like(flows.app, key)))
})

/** @internal */
export const activate = Effect.fnUntraced(function*(call: Call, row: typeof invitations.$inferSelect, input: unknown) {
  const app = call.installed?.find((app) => app.id === row.app)
  if (!app) return yield* new Missing()
  if (!Schema.is(Recipient)(input) || input.guestId !== row.guestId) return yield* new Invalid({ field: "guestId" })

  // The app's access rules changed since the invitation was issued.
  if (!permits(app, row.role, row.actions)) return yield* new Conflict()

  // Serialize competing confirmations, even when there is no existing grant to lock.
  const [guest] = yield* call.tx.select().from(guests).where(eq(guests.id, input.guestId)).for("update")
  if (!guest) return yield* new Missing()
  if (guest.disabled) return yield* new Forbidden()
  const [active] = yield* call.tx.select({ id: workspaceGrants.id }).from(workspaceGrants).where(and(
    eq(workspaceGrants.guest, guest.id),
    eq(workspaceGrants.installation, row.app),
    eq(workspaceGrants.revoked, false),
    gt(workspaceGrants.expires, call.now)
  )).limit(1)
  if (active) return yield* new Conflict()
  yield* disconnect(call, guest.id, row.app)
  yield* call.tx.insert(workspaceGrants).values({
    id: row.id,
    issuer: row.owner,
    installation: row.app,
    guest: guest.id,
    workspace: row.workspace,
    tester: row.role === "tester",
    expires: row.expires,
    actions: row.actions,
    revision: row.revision
  })
})

/** @internal */
export const narrow = Effect.fnUntraced(function*(call: Call, owner: OwnerId, input: unknown) {
  if (!Schema.is(Narrow)(input)) return yield* new Invalid()
  const [row] = yield* call.tx.select().from(invitations).where(
    and(
      eq(invitations.owner, owner),
      eq(invitations.id, input.id),
      eq(invitations.confirmed, true),
      eq(invitations.revoked, false),
      gt(invitations.expires, call.now)
    )
  ).for("update")
  if (!row) return yield* new Missing()
  if (row.revision !== input.revision) return yield* new Conflict()
  if (
    !input.actions.some(read) || input.actions.length >= row.actions.length ||
    new Set(input.actions).size !== input.actions.length || !input.actions.every((a) => row.actions.includes(a))
  ) return yield* new Invalid({ field: "actions" })
  const change = { actions: [...input.actions], revision: row.revision + 1 }
  const [grant] = yield* call.tx.update(workspaceGrants).set(change).where(
    and(eq(workspaceGrants.id, row.id), eq(workspaceGrants.revoked, false), eq(workspaceGrants.revision, row.revision))
  ).returning({ id: workspaceGrants.id })
  if (!grant) return yield* new Conflict()
  yield* call.tx.update(invitations).set(change).where(eq(invitations.id, row.id))
  yield* audit(call, "invitation.narrow", row.id)
  return grant
})

/** @internal */
export const revokeWorkspaces = Effect.fnUntraced(function*(call: Call, scope?: { guest: string } | { id: string }) {
  yield* call.tx.update(workspaceGrants).set({ revoked: true, revision: sql`${workspaceGrants.revision}+1` })
    .where(
      and(
        eq(workspaceGrants.revoked, false),
        !scope
          ? undefined
          : "guest" in scope
          ? eq(workspaceGrants.guest, scope.guest)
          : eq(workspaceGrants.id, scope.id)
      )
    )
  if (scope && "guest" in scope) {
    yield* call.tx.delete(families).where(and(eq(families.kind, "guest"), eq(families.subject, scope.guest)))
  }
})
