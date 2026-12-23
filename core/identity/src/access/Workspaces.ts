/**
 * Authority for installed workspaces. A claim alone never creates a grant.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { Conflict, Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { GuestId, type OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, like, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { audit, type InstalledApp, RequestContext } from "../Contract.ts"
import { families, flows } from "../Schema.ts"
import { guests, invitations, workspaceGrants } from "./Schema.ts"

const Actions = Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(64))
const Narrow = Schema.Struct({ id: Uuid, actions: Actions, revision: Schema.Int })
const Recipient = Schema.Struct({ guestId: GuestId })
const read = (action: string) => /\.(read|list)$/.test(action)

type App = InstalledApp

/**
 * Checks that a role may hold `actions` on an app: only distinct actions the release and grants allow, with at
 * least one read, and only reads for a reader.
 *
 * @internal
 */
export const permits = (app: App, role: string, actions: ReadonlyArray<string>) => {
  const access = app.release?.manifest.access
  return !!access && (role === "reader" || role === "contributor" || (role === "tester" && access.tester)) &&
    actions.some(read) && new Set(actions).size === actions.length &&
    actions.every((action) =>
      access.actions.includes(action) && app.grants.includes(action) && (role !== "reader" || read(action))
    )
}

// Existing app sessions are pinned to a grant. Clear outstanding sign-in codes before switching workspaces.
const disconnect = Effect.fnUntraced(function*(guest: string, app: string) {
  const tx = yield* CurrentTransaction

  const ids = tx.select({ id: families.id }).from(families).where(
    and(eq(families.kind, "guest"), eq(families.subject, guest))
  )
  const key = "installed:" + app + ":%"
  yield* tx.delete(flows).where(and(inArray(flows.family, ids), like(flows.app, key)))
})

/**
 * Issues the workspace grant of a confirmed invitation to its guest. Fails `Conflict` when the app's access rules
 * changed or the guest already holds an active grant.
 *
 * @internal
 */
export const activate = Effect.fnUntraced(function*(row: typeof invitations.$inferSelect, input: unknown) {
  const tx = yield* CurrentTransaction
  const { installed, now } = yield* RequestContext

  const app = installed?.find((app) => app.id === row.app)
  if (!app) return yield* new Missing()
  if (!Schema.is(Recipient)(input) || input.guestId !== row.guestId) return yield* new Invalid({ field: "guestId" })

  // The app's access rules changed since the invitation was issued.
  if (!permits(app, row.role, row.actions)) return yield* new Conflict()

  // Serialize competing confirmations, even when there is no existing grant to lock.
  const [guest] = yield* tx.select().from(guests).where(eq(guests.id, input.guestId)).for("update")
  if (!guest) return yield* new Missing()
  if (guest.disabled) return yield* new Forbidden()
  const [active] = yield* tx.select({ id: workspaceGrants.id }).from(workspaceGrants).where(and(
    eq(workspaceGrants.guest, guest.id),
    eq(workspaceGrants.installation, row.app),
    eq(workspaceGrants.revoked, false),
    gt(workspaceGrants.expires, now)
  )).limit(1)
  if (active) return yield* new Conflict()
  yield* disconnect(guest.id, row.app)
  yield* tx.insert(workspaceGrants).values({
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

/**
 * Removes actions from a confirmed invitation and its workspace grant at the expected revision.
 *
 * @internal
 */
export const narrow = Effect.fnUntraced(function*(owner: OwnerId, input: unknown) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  if (!Schema.is(Narrow)(input)) return yield* new Invalid()
  const [row] = yield* tx.select().from(invitations).where(
    and(
      eq(invitations.owner, owner),
      eq(invitations.id, input.id),
      eq(invitations.confirmed, true),
      eq(invitations.revoked, false),
      gt(invitations.expires, now)
    )
  ).for("update")
  if (!row) return yield* new Missing()
  if (row.revision !== input.revision) return yield* new Conflict()
  if (
    !input.actions.some(read) || input.actions.length >= row.actions.length ||
    new Set(input.actions).size !== input.actions.length || !input.actions.every((a) => row.actions.includes(a))
  ) return yield* new Invalid({ field: "actions" })
  const change = { actions: [...input.actions], revision: row.revision + 1 }
  const [grant] = yield* tx.update(workspaceGrants).set(change).where(
    and(eq(workspaceGrants.id, row.id), eq(workspaceGrants.revoked, false), eq(workspaceGrants.revision, row.revision))
  ).returning({ id: workspaceGrants.id })
  if (!grant) return yield* new Conflict()
  yield* tx.update(invitations).set(change).where(eq(invitations.id, row.id))
  yield* audit("invitation.narrow", row.id)
  return grant
})

/**
 * Revokes workspace grants: one grant by id, every grant of a guest along with its sessions, or all grants.
 *
 * @internal
 */
export const revokeWorkspaces = Effect.fnUntraced(function*(scope?: { guest: GuestId } | { id: string }) {
  const tx = yield* CurrentTransaction

  yield* tx.update(workspaceGrants).set({ revoked: true, revision: sql`${workspaceGrants.revision}+1` })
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
    yield* tx.delete(families).where(and(eq(families.kind, "guest"), eq(families.subject, scope.guest)))
  }
})
