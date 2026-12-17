/**
 * Installation discovery, current authority and redacted change history.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { guestActive } from "@envoyos/identity/access/Invitations"
import { invitations } from "@envoyos/identity/access/Schema"
import { audit, type Call, denied } from "@envoyos/identity/Contract"
import { evaluate } from "@envoyos/policy/Decision"
import { displayName } from "@envoyos/sdk/Application"
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { timingSafeEqual } from "node:crypto"
import { history, installations, operations } from "./Schema.ts"

/** @internal */
export type Installation = typeof installations.$inferSelect

/** @internal */
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", {}) {}

const canEnable = (row: Installation) =>
  row.status === "disabled" && row.healthy && (row.release.manifest.profile === "static" || !!row.credential)

/** @internal */
export const visible = (row: Installation & { lastUsed?: number | null }) => ({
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
  web: row.release.manifest.surfaces?.includes("web") ?? false,
  ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {}),
  nameSource: row.lockedName !== null
    ? "operator" as const
    : row.name !== null
    ? "owner" as const
    : "publisher" as const,
  canEnable: canEnable(row),
  nameLocked: row.lockedName !== null,
  lastUsed: row.lastUsed ?? null,
  ...row.release.manifest.capabilities
})

/** @internal */
export const inventory = Effect.fnUntraced(function*(call: Call) {
  if (call.actor?.kind !== "owner") return yield* denied
  const rows = yield* call.tx.select({
    row: installations,
    lastUsed: sql<number | null>`(
    select max(${history.at}) from ${history} where ${history.installation}=${installations.id}
    and ${history.action} in ('access','login') and ${history.outcome}='allow'
  )`.mapWith(Number)
  }).from(installations).orderBy(asc(installations.slug))
  return rows.map(({ row, lastUsed }) => visible({ ...row, lastUsed }))
})

/** @internal */
export const listActive = (call: Call) =>
  call.tx.select().from(installations)
    .where(and(eq(installations.status, "active"), eq(installations.healthy, true))).orderBy(asc(installations.slug))

/** @internal */
export const active = Effect.fn("Registry.active")(function*(call: Call, id: string) {
  if (!Schema.is(Schema.String.check(Schema.isUUID()))(id)) return yield* denied
  const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, id)).for("share")
  if (
    !row || row.restoring || row.status !== "active" || !row.healthy || row.release.manifest.profile === "static" ||
    !row.credential
  ) return yield* denied
  return { ...row, credential: row.credential }
})

/** @internal */
export const requireCredential = Effect.fn("Registry.authenticate")(function*(call: Call, id: string, token: string) {
  const row = yield* active(call, id)
  if (!token || !timingSafeEqual(Buffer.from(row.credential), Buffer.from(sha256Base64Url(token)))) return yield* denied
  return row
})

const invitation = Effect.fnUntraced(function*(call: Call, row: Installation, operation?: string) {
  if (call.actor?.kind !== "guest" || !(yield* guestActive(call, call.actor.id))) return

  // A longer invitation for another operation must not hide a shorter matching grant.
  const roles = operation === undefined
    ? undefined
    : /\.(read|list)$/.test(operation)
    ? [operation, "reader", "viewer"]
    : [operation]

  const [grant] = yield* call.tx.select().from(invitations).where(and(
    eq(invitations.app, row.id),
    eq(invitations.guestId, call.actor.id),
    eq(invitations.confirmed, true),
    eq(invitations.revoked, false),
    gt(invitations.expires, call.now),
    roles && inArray(invitations.role, roles)
  )).orderBy(desc(invitations.expires)).limit(1).for("share")
  return grant
})

/** @internal */
export const allowsLogin = Effect.fnUntraced(function*(call: Call, row: Installation) {
  return !row.restoring && row.status === "active" && row.healthy &&
    (call.actor?.kind === "owner" || Boolean(yield* invitation(call, row)))
})

/** @internal */
export const record = Effect.fnUntraced(
  function*(
    call: Call,
    row: Installation,
    action: string,
    previousRevision: number,
    reason = action,
    outcome = "allow"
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

/** @internal */
export const decide = Effect.fn("Registry.decide")(
  function*(call: Call, row: Installation, input: { operation: string; resource: string }, simulation = false) {
    const actor = call.actor
    const guest = yield* invitation(call, row, input.operation)
    const { required, optional } = row.release.manifest.capabilities

    const decision = evaluate({
      installation: row.id,
      subject: actor?.kind ?? "installation",
      principal: actor?.id ?? "",
      now: call.now,
      active: !row.restoring && row.status === "active" && row.healthy,
      ...input,
      declared: [...required, ...optional],
      granted: row.grants,
      accessible: actor?.kind === "owner" || Boolean(guest),
      ...(guest && actor
        ? {
          delegation: {
            installation: row.id,
            subject: "guest",
            principal: actor.id,
            ...input,
            expires: guest.expires,
            revoked: guest.revoked
          }
        }
        : {})
    })
    if (!simulation) {
      yield* record(call, row, "access", row.revision, input.operation + " · " + decision.reason, decision.decision)
    }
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
export const change = Effect.fn("Registry.change")(function*(call: Call, id: string, input: Change) {
  if (call.actor?.kind !== "owner" || (!call.actor.fresh && !["disable", "reset", "rename"].includes(input.action))) {
    return yield* denied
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
      if (call.origin !== "local" || (input.name !== null && !Schema.is(displayName)(input.name))) return yield* denied
      patch.lockedName = input.name
      break
    case "rename":
    case "reset":
      if (row.lockedName !== null || (input.action === "rename" && !Schema.is(displayName)(input.name))) {
        return yield* denied
      }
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
