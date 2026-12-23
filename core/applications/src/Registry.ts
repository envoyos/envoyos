/**
 * Installation discovery, credentials and the owner changes recorded in their history.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { displayName, InstallationId } from "@envoyos/sdk/Identifiers"
import { and, asc, eq, getTableColumns, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { timingSafeEqual } from "node:crypto"

import { history, type historyOutcomes, installations, operations } from "./Schema.ts"

/**
 * An installation row as stored.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Installation = typeof installations.$inferSelect

/**
 * The installation changed, is restoring or is in a state that does not allow the requested change. `reason` says
 * which, when a deployment plan is refused, and `detail` says what to do instead, when that is more than reviewing
 * again.
 *
 * - `Restoring`: a restore holds the installation.
 * - `Reinstall`: the apply names an installation ID that existed before.
 * - `Publisher`: the release is signed by a different publisher than the installed one.
 * - `Disabled`: the owner disabled the installation.
 * - `Profile`: the release switches between the static and server profiles.
 * - `Schema`: the release's schema range does not overlap the installed one.
 * - `Origin`: another installation holds the origin.
 * - `Changed`: the plan, its pending apply or the installation changed since the review.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", {
  reason: Schema.optionalKey(
    Schema.Literals(["Restoring", "Reinstall", "Publisher", "Disabled", "Profile", "Schema", "Origin", "Changed"])
  ),
  detail: Schema.optionalKey(Schema.String)
}) {}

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
 * How a credential check reads the installation row. `share` locks it `FOR SHARE`, so a release change waits for the
 * transaction, which a path that writes state depending on the release needs. `none` reads it without a lock for a
 * path that only reads: a row lock is a write that dirties the page and adds WAL on the hottest row.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Lock = "share" | "none"

/**
 * Reads an installation that serves backend calls, locked `FOR SHARE` unless `lock` is `none`. Fails with `Missing`
 * when it is unknown, restoring, inactive, unhealthy, static or has no credential.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const active = Effect.fn("Registry.active")(function*(id: string, lock: Lock = "share") {
  const tx = yield* CurrentTransaction

  if (!Schema.is(InstallationId)(id)) return yield* new Missing()

  const query = tx.select().from(installations).where(eq(installations.id, id))
  const [row] = yield* lock === "share" ? query.for("share") : query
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
 * Authenticates an installation by its bearer token, reading the row with `lock` as `active` does. Fails with
 * `Unauthorized` when the installation does not serve backend calls or the token does not match.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const requireCredential = Effect.fn("Registry.authenticate")(function*(
  id: string,
  token: string,
  lock: Lock = "share"
) {
  // A credential for an installation that is not active is no credential at all.
  const row = yield* active(id, lock).pipe(Effect.catchTag("Missing", () => Effect.fail(new Unauthorized())))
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
      patch.proofKey = null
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
