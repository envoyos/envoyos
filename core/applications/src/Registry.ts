/**
 * Installation discovery, current authority and redacted change history.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { guests, workspaceGrants } from "@envoyos/identity/access/Schema"
import { audit, type Call } from "@envoyos/identity/Contract"
import { evaluate } from "@envoyos/policy/Decision"
import { displayName } from "@envoyos/sdk/Application"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, asc, eq, getTableColumns, gt, inArray, isNull, lt, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { timingSafeEqual } from "node:crypto"
import { history, type historyOutcomes, installations, operations } from "./Schema.ts"

/** @internal */
export type Installation = typeof installations.$inferSelect

/** @internal */
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", {}) {}

const canEnable = (row: Installation) =>
  row.status === "disabled" && row.healthy && (row.release.manifest.profile === "static" || !!row.credential)

/** @internal */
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

/** @internal */
export const inventory = Effect.fnUntraced(function*(call: Call) {
  if (call.actor?.kind !== "owner") return yield* new Forbidden()
  const rows = yield* call.tx.select().from(installations).orderBy(asc(installations.slug))
  return rows.map(visible)
})

/** @internal */
export const listActive = (call: Call) =>
  call.tx.select().from(installations)
    .where(and(eq(installations.status, "active"), eq(installations.healthy, true))).orderBy(asc(installations.slug))

// Only an active, healthy, non-static installation with a credential serves backend calls.
const serving = (
  row: Pick<Installation, "restoring" | "status" | "healthy" | "credential">,
  profile: string | null | undefined
): row is typeof row & { readonly credential: string } =>
  !row.restoring && row.status === "active" && row.healthy && profile !== "static" && row.credential !== null

const authentic = (credential: string, token: string) =>
  token !== "" && timingSafeEqual(Buffer.from(credential), Buffer.from(sha256Base64Url(token)))

/** @internal */
export const active = Effect.fn("Registry.active")(function*(call: Call, id: string) {
  if (!Schema.is(InstallationId)(id)) return yield* new Missing()
  const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, id)).for("share")
  if (!row || !serving(row, row.release.manifest.profile)) return yield* new Missing()
  return { ...row, credential: row.credential }
})

const { release: _release, ...headerColumns } = getTableColumns(installations)

/**
 * `active` without the `release` document, for hot paths that cache releases by `id`, `revision` and `digest`. Every
 * release change bumps `revision`, and `digest` is the hash of the release descriptor.
 * @internal
 */
export const activeHeader = Effect.fn("Registry.activeHeader")(function*(call: Call, id: string) {
  if (!Schema.is(InstallationId)(id)) return yield* new Missing()
  const [row] = yield* call.tx.select({
    ...headerColumns,
    profile: sql<string | null>`${installations.release}->'manifest'->>'profile'`
  }).from(installations).where(eq(installations.id, id)).for("share")
  if (!row || !serving(row, row.profile)) return yield* new Missing()

  const { profile: _profile, ...header } = row
  return { ...header, credential: row.credential }
})

/** @internal */
export const requireCredential = Effect.fn("Registry.authenticate")(function*(call: Call, id: string, token: string) {
  // A credential for an installation that is not active is no credential at all.
  const row = yield* active(call, id).pipe(Effect.catchTag("Missing", () => Effect.fail(new Unauthorized())))
  if (!authentic(row.credential, token)) return yield* new Unauthorized()
  return row
})

/** @internal `requireCredential` without the `release` document. */
export const requireCredentialHeader = Effect.fn("Registry.authenticateHeader")(
  function*(call: Call, id: string, token: string) {
    const row = yield* activeHeader(call, id).pipe(Effect.catchTag("Missing", () => Effect.fail(new Unauthorized())))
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

/** @internal */
export const guestGrant = Effect.fnUntraced(function*(call: Call, row: Installation) {
  if (call.actor?.kind !== "guest" || !row.release.manifest.access) return
  const [match] = yield* call.tx.select({ grant: workspaceGrants }).from(workspaceGrants)
    .innerJoin(guests, eq(guests.id, workspaceGrants.guest))
    .where(and(eligible(call.actor.id, call.now), eq(workspaceGrants.installation, row.id))).limit(1).for("share")
  return match && effective(row, match.grant)
})

/** @internal */
export const guestLauncher = Effect.fnUntraced(function*(call: Call) {
  if (call.actor?.kind !== "guest") return yield* new Forbidden()
  const rows = yield* call.tx.select({ app: installations, grant: workspaceGrants }).from(workspaceGrants)
    .innerJoin(guests, eq(guests.id, workspaceGrants.guest))
    .innerJoin(installations, eq(installations.id, workspaceGrants.installation))
    .where(and(eligible(call.actor.id, call.now), eq(installations.status, "active"), eq(installations.healthy, true)))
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

/** @internal */
export const allowsLogin = Effect.fnUntraced(function*(call: Call, row: Installation) {
  return !row.restoring && row.status === "active" && row.healthy &&
    (call.actor?.kind === "owner" || Boolean(yield* guestGrant(call, row)))
})

/** @internal */
export const record = Effect.fnUntraced(
  function*(
    call: Call,
    row: Installation,
    action: string,
    previousRevision: number,
    reason = action,
    outcome: (typeof historyOutcomes)[number] = "allow"
  ) {
    const [evidence] = yield* call.tx.insert(history).values({
      installation: row.id,
      at: call.now,
      actor: call.actor?.id ?? "installation",
      action,
      target: row.slug,
      reason,
      outcome,
      requestId: call.traceId,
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
    yield* audit(call, "installation." + action, row.id, outcome)
  }
)

/**
 * Sets `last_used` to `call.now` unless it moved within the last minute. A fresh value takes no lock. A row another
 * transaction holds is skipped: request paths lock the installation `FOR SHARE`, and waiting for them could deadlock two
 * concurrent requests.
 *
 * @internal
 */
export const touch = (call: Call, row: Installation) =>
  call.tx.update(installations).set({ lastUsed: call.now }).where(inArray(
    installations.id,
    call.tx.select({ id: installations.id }).from(installations).where(and(
      eq(installations.id, row.id),
      or(isNull(installations.lastUsed), lt(installations.lastUsed, call.now - 60000))
    )).for("no key update", { skipLocked: true })
  ))

/**
 * Evaluates one access request from facts already read: the installation row, the actor and the actor's guest grant
 * (`undefined` for the owner, or for a guest without one). Pure, so a caller may evaluate many operations against one
 * read.
 *
 * @internal
 */
export const decideWith = (
  row: Installation,
  actor: Call["actor"],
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
 * @internal
 */
export const decide = Effect.fn("Registry.decide")(
  function*(call: Call, row: Installation, input: { operation: string; resource: string }, simulation = false) {
    const decision = decideWith(row, call.actor, yield* guestGrant(call, row), input, call.now)
    if (simulation) return decision

    if (decision.decision === "allow") {
      yield* touch(call, row)
      yield* Effect.annotateCurrentSpan({ installationId: row.id, app: row.slug, outcome: decision.decision })
      return decision
    }

    yield* record(
      call,
      row,
      "access",
      row.revision,
      input.operation + " (" + decision.reason + ")",
      decision.decision
    )
    return decision
  }
)

/** @internal */
export type Change =
  & { revision: number }
  & ({ action: "disable" | "enable" | "reset" | "remove" } | { action: "rename"; name: string } | {
    action: "grants"
    grants: ReadonlyArray<string>
  } | { action: "lock"; name: string | null })

/** @internal */
export function validGrants(
  { required, optional }: Installation["release"]["manifest"]["capabilities"],
  grants: ReadonlyArray<string>
) {
  return required.every((name) => grants.includes(name)) && new Set(grants).size === grants.length &&
    grants.every((name) => required.includes(name) || optional.includes(name))
}

/** @internal */
export const change = Effect.fn("Registry.change")(function*(call: Call, id: InstallationId, input: Change) {
  if (call.actor?.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh && !["disable", "reset", "rename"].includes(input.action)) {
    return yield* new FreshSignInRequired()
  }
  const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, id)).for("update")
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
      if (call.origin !== "local") return yield* new Forbidden()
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
  const [pending] = yield* call.tx.select().from(operations).where(eq(operations.installation, id))
  if (pending) {
    if (input.action !== "disable" && input.action !== "remove") return yield* new Conflict()
    yield* call.tx.delete(operations).where(eq(operations.installation, id))
  }
  const [next] = yield* call.tx.update(installations).set(patch).where(eq(installations.id, id)).returning()
  yield* record(call, next, input.action, row.revision)
  return next
})
