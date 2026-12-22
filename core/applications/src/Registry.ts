/**
 * Installation discovery, current authority and redacted change history.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { guests, workspaceGrants } from "@envoyos/identity/access/Schema"
import { type Actor, audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { displayName, InstallationId } from "@envoyos/sdk/Identifiers"
import { and, asc, eq, getTableColumns, gt, inArray, isNull, lt, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { timingSafeEqual } from "node:crypto"

import { evaluate } from "./Decision.ts"
import { history, type historyOutcomes, installations, operations } from "./Schema.ts"

/**
 * An installation row as stored.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Installation = typeof installations.$inferSelect

/**
 * The installation changed, is restoring or is in a state that does not allow the requested change.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", {}) {}

const canEnable = (row: Installation) =>
  row.status === "disabled" && row.healthy && (row.release.manifest.profile === "static" || !!row.credential)

/**
 * The owner-facing view of an installation: its display name and where it came from, web and guest access, and capabilities. Omits the credential and the release document.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const visible = (row: Installation) => ({
  id: row.id,
  slug: row.slug,
  origin: row.origin,
  version: row.release.version,
  publisher: row.publisher,
  status: row.status,
  healthy: row.healthy,
  revision: row.revision,
  grants: row.grants,
  name: row.lockedName ?? row.name ?? row.release.manifest.name,
  defaultName: row.release.manifest.name,
  ...(row.release.manifest.dashboard && { dashboard: row.release.manifest.dashboard }),
  ...(row.release.manifest.connections && { connections: row.release.manifest.connections }),
  web: row.release.manifest.surfaces?.includes("web") ?? false,
  ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {}),
  ...(row.release.manifest.access ?
    {
      guestAccess: {
        tester: row.release.manifest.access.tester,
        actions: row.release.manifest.access.actions.filter((action) => row.grants.includes(action))
      }
    } :
    {}),
  nameSource: row.lockedName !== null
    ? "operator" as const
    : row.name !== null
    ? "owner" as const
    : "publisher" as const,
  canEnable: canEnable(row),
  nameLocked: row.lockedName !== null,
  lastUsed: row.lastUsed,
  ...row.release.manifest.capabilities
})

/**
 * Lists every installation for the owner, ordered by slug. Fails with `Forbidden` for anyone else.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inventory = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (actor?.kind !== "owner") return yield* new Forbidden()

  const rows = yield* tx.select().from(installations).orderBy(asc(installations.slug))

  return rows.map(visible)
})

/**
 * Lists the active, healthy installations, ordered by slug.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listActive = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction

  return yield* tx.select().from(installations)
    .where(and(eq(installations.status, "active"), eq(installations.healthy, true))).orderBy(asc(installations.slug))
})

/**
 * Runs `self` with the active installations of the current transaction loaded into the request context, for the
 * checks that read `RequestContext.installed`.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withInstalled = <A, E, R>(self: Effect.Effect<A, E, R>) =>
  Effect.flatMap(
    listActive(),
    (installed) => Effect.updateService(self, RequestContext, (request) => ({ ...request, installed }))
  )

// Only an active, healthy, non-static installation with a credential serves backend calls.
const serving = (
  row: Pick<Installation, "restoring" | "status" | "healthy" | "credential">,
  profile: string | null | undefined
): row is typeof row & { readonly credential: string } =>
  !row.restoring && row.status === "active" && row.healthy && profile !== "static" && row.credential !== null

const authentic = (credential: string, token: string) =>
  token !== "" && timingSafeEqual(Buffer.from(credential), Buffer.from(sha256Base64Url(token)))

/**
 * Reads an installation that serves backend calls, locked `FOR SHARE`. Fails with `Missing` when it is unknown, restoring, inactive, unhealthy, static or has no credential.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const active = Effect.fn("Registry.active")(function*(id: string) {
  const tx = yield* CurrentTransaction

  if (!Schema.is(InstallationId)(id)) return yield* new Missing()

  const [row] = yield* tx.select().from(installations).where(eq(installations.id, id)).for("share")
  if (!row || !serving(row, row.release.manifest.profile)) return yield* new Missing()

  return { ...row, credential: row.credential }
})

const { release: _release, ...headerColumns } = getTableColumns(installations)

/**
 * `active` without the `release` document, for hot paths that cache releases by `id`, `revision` and `digest`. Every
 * release change bumps `revision`, and `digest` is the hash of the release descriptor.
 * @internal
 */
export const activeHeader = Effect.fn("Registry.activeHeader")(function*(id: string) {
  const tx = yield* CurrentTransaction

  if (!Schema.is(InstallationId)(id)) return yield* new Missing()

  const [row] = yield* tx.select({
    ...headerColumns,
    profile: sql<string | null>`${installations.release}->'manifest'->>'profile'`
  }).from(installations).where(eq(installations.id, id)).for("share")
  if (!row || !serving(row, row.profile)) return yield* new Missing()

  const { profile: _profile, ...header } = row
  return { ...header, credential: row.credential }
})

/**
 * Authenticates an installation by its bearer token. Fails with `Unauthorized` when the installation does not serve backend calls or the token does not match.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const requireCredential = Effect.fn("Registry.authenticate")(function*(id: string, token: string) {
  // A credential for an installation that is not active is no credential at all.
  const row = yield* active(id).pipe(Effect.catchTag("Missing", () => Effect.fail(new Unauthorized())))
  if (!authentic(row.credential, token)) return yield* new Unauthorized()

  return row
})

/**
 * `requireCredential` without the `release` document.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const requireCredentialHeader = Effect.fn("Registry.authenticateHeader")(
  function*(id: string, token: string) {
    const row = yield* activeHeader(id).pipe(Effect.catchTag("Missing", () => Effect.fail(new Unauthorized())))
    if (!authentic(row.credential, token)) return yield* new Unauthorized()

    return row
  }
)

const eligible = (actor: string, now: number) =>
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
 * Appends an installation history row and an audit row for an action by the current actor, and tags the current span with the row's ID.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const record = Effect.fnUntraced(
  function*(
    row: Installation,
    action: string,
    previousRevision: number,
    reason = action,
    outcome: (typeof historyOutcomes)[number] = "allow"
  ) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now, traceId } = yield* RequestContext

    const [evidence] = yield* tx.insert(history).values({
      installation: row.id,
      at: now,
      actor: actor?.id ?? "installation",
      action,
      target: row.slug,
      reason,
      outcome,
      requestId: traceId,
      previousRevision,
      revision: row.revision,
      digest: row.digest,
      grants: row.grants
    }).returning({ id: history.id })

    yield* Effect.annotateCurrentSpan({
      installationId: row.id,
      app: row.slug,
      outcome,
      ...action === "access" ? { decisionId: evidence.id } : { operationId: evidence.id }
    })
    yield* audit("installation." + action, row.id, outcome)
  }
)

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
export const decide = Effect.fn("Registry.decide")(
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

/**
 * A change the owner requests at a known installation revision.
 * @internal
 */
export type Change =
  & { revision: number }
  & ({ action: "disable" | "enable" | "reset" | "remove" } | { action: "rename"; name: string } | {
    action: "grants"
    grants: ReadonlyArray<string>
  } | { action: "lock"; name: string | null })

/**
 * Whether grants include every required capability, only declared ones and no duplicates.
 * @internal
 */
export function validGrants(
  { required, optional }: Installation["release"]["manifest"]["capabilities"],
  grants: ReadonlyArray<string>
) {
  return required.every((name) => grants.includes(name)) && new Set(grants).size === grants.length &&
    grants.every((name) => required.includes(name) || optional.includes(name))
}

/**
 * Applies an owner change at the expected revision and records it. Fails with `Conflict` on a stale revision or an invalid transition, and asks for a fresh sign-in before anything but disable, reset or rename.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Registry.change")(function*(id: InstallationId, input: Change) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { origin } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh && !["disable", "reset", "rename"].includes(input.action)) {
    return yield* new FreshSignInRequired()
  }

  const [row] = yield* tx.select().from(installations).where(eq(installations.id, id)).for("update")
  if (!row || row.restoring || row.revision !== input.revision || row.status === "removed") return yield* new Conflict()

  const patch: Partial<Installation> = { revision: row.revision + 1 }
  switch (input.action) {
    case "enable":
      if (!canEnable(row)) return yield* new Conflict()
      patch.status = "active"
      break
    case "disable":
      if (row.status !== "active") return yield* new Conflict()
      patch.status = "disabled"
      break
    case "remove":
      if (row.status === "active") return yield* new Conflict()
      patch.status = "removed"
      patch.credential = null
      patch.healthy = false
      patch.grants = []
      break
    case "lock":
      if (origin !== "local") return yield* new Forbidden()
      if (input.name !== null && !Schema.is(displayName)(input.name)) return yield* new Invalid({ field: "name" })
      patch.lockedName = input.name
      break
    case "rename":
    case "reset":
      if (row.lockedName !== null) return yield* new Forbidden()
      if (input.action === "rename" && !Schema.is(displayName)(input.name)) return yield* new Invalid({ field: "name" })
      patch.name = input.action === "rename" ? input.name.trim() : null
      break
    case "grants":
      if (!validGrants(row.release.manifest.capabilities, input.grants)) return yield* new Conflict()
      patch.grants = input.grants
  }

  const [pending] = yield* tx.select().from(operations).where(eq(operations.installation, id))
  if (pending) {
    if (input.action !== "disable" && input.action !== "remove") return yield* new Conflict()
    yield* tx.delete(operations).where(eq(operations.installation, id))
  }

  const [next] = yield* tx.update(installations).set(patch).where(eq(installations.id, id)).returning()
  yield* record(next, input.action, row.revision)

  return next
})
