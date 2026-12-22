/**
 * Access decisions for installed applications: guest grants, sign-in eligibility and per-operation authority.
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { guests, workspaceGrants } from "@envoyos/identity/access/Schema"
import { type Actor, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import type { GuestId } from "@envoyos/sdk/Identifiers"
import { and, asc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm"
import { Effect } from "effect"

import { evaluate } from "./Decision.ts"
import { type Installation, record, visible } from "./Registry.ts"
import { installations } from "./Schema.ts"

const eligible = (actor: GuestId, now: number) =>
  and(
    eq(workspaceGrants.guest, actor),
    eq(guests.disabled, false),
    eq(workspaceGrants.revoked, false),
    gt(workspaceGrants.expires, now)
  )

const effective = (row: Installation, grant: typeof workspaceGrants.$inferSelect) => {
  const access = row.release.manifest.access
  if (!access || (grant.tester && !access.tester)) return

  const actions = grant.actions.filter((action) => access.actions.includes(action) && row.grants.includes(action))
  if (!actions.some((action) => /\.(read|list)$/.test(action))) return

  const { id, workspace, revision, expires, tester } = grant
  return { id, workspace, actions, revision, expires, tester }
}

/**
 * The current guest's effective grant for an installation, locked `FOR SHARE`. `undefined` for any other actor, or when no grant gives at least one read or list action.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const guestGrant = Effect.fnUntraced(function*(row: Installation) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "guest" || !row.release.manifest.access) return

  const [match] = yield* tx.select({ grant: workspaceGrants }).from(workspaceGrants)
    .innerJoin(guests, eq(guests.id, workspaceGrants.guest))
    .where(and(eligible(actor.id, now), eq(workspaceGrants.installation, row.id))).limit(1).for("share")

  return match && effective(row, match.grant)
})

/**
 * The web apps the current guest may open, with a version that changes when the app or the grant changes. Fails with `Forbidden` for anyone but a guest.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const guestLauncher = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "guest") return yield* new Forbidden()

  const rows = yield* tx.select({ app: installations, grant: workspaceGrants }).from(workspaceGrants)
    .innerJoin(guests, eq(guests.id, workspaceGrants.guest))
    .innerJoin(installations, eq(installations.id, workspaceGrants.installation))
    .where(and(eligible(actor.id, now), eq(installations.status, "active"), eq(installations.healthy, true)))
    .orderBy(asc(installations.slug))

  return rows.flatMap(({ app, grant }) => {
    if (app.restoring || !app.credential || !app.release.manifest.surfaces?.includes("web") || !effective(app, grant)) {
      return []
    }

    return [{
      id: app.id,
      name: visible(app).name,
      href: app.origin,
      tester: grant.tester,
      expires: grant.expires,
      version: [app.revision, grant.id, grant.revision].join("/")
    }]
  })
})

/**
 * Whether the current actor may sign in to an installation: the owner, or a guest with an effective grant, while it is active and healthy.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const allowsLogin = Effect.fnUntraced(function*(row: Installation) {
  const actor = yield* CurrentActor

  return !row.restoring && row.status === "active" && row.healthy &&
    (actor?.kind === "owner" || Boolean(yield* guestGrant(row)))
})

/**
 * Sets `last_used` to the request time unless it moved within the last minute. A fresh value takes no lock. A row another
 * transaction holds is skipped: request paths lock the installation `FOR SHARE`, and waiting for them could deadlock two
 * concurrent requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const touch = Effect.fnUntraced(function*(row: Installation) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  yield* tx.update(installations).set({ lastUsed: now }).where(inArray(
    installations.id,
    tx.select({ id: installations.id }).from(installations).where(and(
      eq(installations.id, row.id),
      or(isNull(installations.lastUsed), lt(installations.lastUsed, now - 60000))
    )).for("no key update", { skipLocked: true })
  ))
})

/**
 * Evaluates one access request from facts already read: the installation row, the actor and the actor's guest grant
 * (`undefined` for the owner, or for a guest without one). Pure, so a caller may evaluate many operations against one
 * read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decideWith = (
  row: Installation,
  actor: Actor | undefined,
  guest: ReturnType<typeof effective>,
  input: { operation: string; resource: string },
  now: number
) => {
  const { required, optional } = row.release.manifest.capabilities

  return evaluate({
    installation: row.id,
    subject: actor?.kind ?? "installation",
    principal: actor?.id ?? "",
    now,
    active: !row.restoring && row.status === "active" && row.healthy,
    ...input,
    declared: [...required, ...optional],
    granted: row.grants,
    accessible: actor?.kind === "owner" || Boolean(guest?.actions.includes(input.operation)),
    ...(guest && actor
      ? {
        delegation: {
          installation: row.id,
          subject: "guest",
          principal: actor.id,
          ...input,
          expires: guest.expires,
          revoked: false
        }
      }
      : {})
  })
}

/**
 * Evaluates one access request. Allowed decisions update `last_used` only. Denials, limits and approvals write a
 * history and an audit row. A simulation writes nothing.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decide = Effect.fn("Access.decide")(
  function*(row: Installation, input: { operation: string; resource: string }, simulation = false) {
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    const decision = decideWith(row, actor, yield* guestGrant(row), input, now)
    if (simulation) return decision

    if (decision.decision === "allow") {
      yield* touch(row)
      yield* Effect.annotateCurrentSpan({ installationId: row.id, app: row.slug, outcome: decision.decision })
      return decision
    }

    yield* record(
      row,
      "access",
      row.revision,
      input.operation + " (" + decision.reason + ")",
      decision.decision
    )

    return decision
  }
)
