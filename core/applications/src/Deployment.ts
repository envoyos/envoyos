/**
 * Trusted local operator protocol. Every transition runs in a single database transaction.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import type { Call } from "@envoyos/identity/Contract"
import { displayName } from "@envoyos/sdk/Application"
import { Forbidden, FreshSignInRequired, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { applicationId, InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, eq, ne, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"
import { change, Conflict, type Installation, record, validGrants, visible } from "./Registry.ts"
import { fingerprint, reservedNames, SignedRelease, verify } from "./Release.ts"
import { history, installations, operations } from "./Schema.ts"

const id = InstallationId
const secret = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_.-]{32,256}$/))
const proposal = { signed: SignedRelease, origin: Schema.NonEmptyString, grants: Schema.Array(Schema.NonEmptyString) }
const command = Schema.Union([
  Schema.Struct({ action: Schema.Literal("plan"), ...proposal }),
  Schema.Struct({
    action: Schema.Literal("apply"),
    ...proposal,
    id,
    hash: fingerprint,
    publisher: fingerprint,
    credential: secret
  }),
  Schema.Struct({ action: Schema.Literal("enroll"), id, token: secret }),
  Schema.Struct({ action: Schema.Literal("progress"), operation: Uuid, step: Schema.Int }),
  Schema.Struct({ action: Schema.Literals(["activate", "fail"]), operation: Uuid }),
  Schema.Struct({ action: Schema.Literal("list") }),
  Schema.Struct({
    action: Schema.Literal("health"),
    slug: applicationId,
    revision: Schema.Int,
    healthy: Schema.Boolean
  }),
  Schema.Struct({
    action: Schema.Literal("lock"),
    slug: applicationId,
    name: Schema.NullOr(displayName),
    revision: Schema.Int
  }),
  Schema.Struct({ action: Schema.Literal("purge"), slug: applicationId, id, revision: Schema.Int }),
  Schema.Struct({
    action: Schema.Literals(["disable", "enable", "remove", "doctor"]),
    slug: applicationId,
    revision: Schema.optionalKey(Schema.Int)
  })
])

const describe = (row: Installation) => ({
  ...visible(row),
  restoreGeneration: row.restoreGeneration,
  restoring: row.restoring,
  digest: row.digest,
  image: row.release.image
})

const propose = Effect.fn("Deployment.plan")(
  function*(call: Call, domain: string, input: Extract<typeof command.Type, { signed: unknown }>) {
    const { release, digest, publisher } = yield* verify(input.signed)
    const { id: slug, capabilities } = release.manifest
    const { origin, grants } = input
    const label = origin.slice(8).split(".")[0]
    if (
      !label || !Schema.is(applicationId)(label) || reservedNames.includes(label) ||
      origin !== "https://" + label + "." + domain || call.apps.includes(label) || call.apps.includes(slug) ||
      !validGrants(capabilities, grants)
    ) return yield* new Invalid()
    const [previous] = yield* call.tx.select().from(installations).where(eq(installations.slug, slug)).for("update")
    if (previous?.restoring) return yield* new Conflict()
    const applying = input.action === "apply"
    const installation = previous?.id ?? (applying ? input.id : InstallationId.make(randomUUID()))
    if (!previous && applying) {
      const [prior] = yield* call.tx.select({ id: history.id }).from(history).where(
        eq(history.installation, installation)
      ).limit(1)
      if (prior) return yield* new Conflict()
    }
    const [pending] = yield* call.tx.select().from(operations).where(eq(operations.installation, installation))
    if (
      previous &&
      (previous.publisher !== publisher || previous.status === "disabled" ||
        (previous.release.manifest.profile === "static") !== (release.manifest.profile === "static") ||
        ((previous.status === "active" || previous.status === "removed") &&
          (release.schema.min > previous.release.schema.max || release.schema.max < previous.release.schema.min)))
    ) return yield* new Conflict()
    for (const table of [installations, operations] as const) {
      const [taken] = yield* call.tx.select({ origin: table.origin }).from(table).where(
        and(eq(table.origin, origin), ne("installation" in table ? table.installation : table.id, installation))
      )
      if (taken) return yield* new Conflict()
    }
    const revision = previous?.revision ?? 0
    const plan = {
      id: installation,
      slug,
      origin,
      revision,
      publisher,
      digest,
      image: release.image,
      version: release.version,
      ...capabilities,
      grants,
      previousGrants: previous?.grants ?? [],
      schema: release.schema
    }
    const hash = sha256Hex(JSON.stringify({ domain, plan }))
    if (!applying) return { ...plan, hash }
    if (input.id !== installation || input.hash !== hash || input.publisher !== publisher) return yield* new Conflict()
    const token = sha256Base64Url(input.credential)
    if (pending) {
      if (pending.hash !== hash) return yield* new Conflict()
      if (pending.token !== token) {
        if (pending.step > 1) return yield* new Conflict()
        yield* call.tx.update(operations).set({ token, credential: null }).where(
          eq(operations.operation, pending.operation)
        )
      }
      return { id: installation, operation: pending.operation, step: pending.step, revision }
    }
    const row = previous ?? (yield* call.tx.insert(installations).values({
      id: installation,
      slug,
      origin,
      publisher,
      digest,
      release,
      status: "provisioning",
      revision,
      grants: []
    }).returning())[0]
    if (!row) return yield* new Conflict()
    const [created] = yield* call.tx.insert(operations).values({
      installation,
      hash,
      release,
      origin,
      grants,
      digest,
      token,
      revision
    }).returning()
    if (!created) return yield* new Conflict()
    yield* record(call, row, "plan", revision, hash)
    return { id: installation, operation: created.operation, step: 0, revision }
  }
)

/**
 * Durable work of one installation. `busy` means a run is executing. `wakeAt` is the earliest due time, in Unix
 * milliseconds, of a run waiting for a worker.
 * @internal
 */
export interface Work {
  readonly busy: boolean
  readonly wakeAt: number | null
}

const idle: Work = { busy: false, wakeAt: null }

/** @internal */
export const execute = Effect.fn("Deployment.execute")(function*<E>(
  call: Call,
  domain: string,
  body: unknown,
  pendingRemoval: (tx: Call["tx"], app: string) => Effect.Effect<boolean, E>,
  retireStorage: (tx: Call["tx"], scope: { app: string }, now: number) => Effect.Effect<void, E>,
  pendingWork: (tx: Call["tx"]) => Effect.Effect<ReadonlyMap<string, Work>, E>
) {
  if (call.origin !== "local" || call.actor?.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  const input = yield* Schema.decodeUnknownEffect(command)(body, { onExcessProperty: "error" }).pipe(
    Effect.catch(() => Effect.fail(new Invalid()))
  )
  // Serialize reservations across the live and pending origin indexes.
  yield* call.tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('core.installations',0))`)
  if (input.action === "list") {
    const rows = yield* call.tx.select({ row: installations, operation: operations.operation }).from(installations)
      .leftJoin(operations, eq(operations.installation, installations.id)).orderBy(installations.slug)
    const work = yield* pendingWork(call.tx)

    return rows.map(({ row, operation }) => ({
      ...describe(row),
      pending: operation !== null || !!row.restoring,
      work: work.get(row.id) ?? idle
    }))
  }
  if ("signed" in input) return yield* propose(call, domain, input)
  if ("slug" in input) {
    const [row] = yield* call.tx.select().from(installations).where(eq(installations.slug, input.slug)).for("update")
    if (!row || (input.revision !== undefined && input.revision !== row.revision)) return yield* new Conflict()
    if (row.restoring && input.action !== "doctor") return yield* new Conflict()
    if (input.action === "doctor" || input.action === "health") {
      const [pending] = yield* call.tx.select({ id: operations.operation }).from(operations).where(
        eq(operations.installation, row.id)
      )
      if (!("healthy" in input)) {
        const cleanupPending = row.status === "removed" && (yield* pendingRemoval(call.tx, row.id))
        return { ...describe(row), pending: !!pending || !!row.restoring, cleanupPending }
      }
      if (pending || (row.status !== "active" && row.status !== "disabled")) return yield* new Conflict()
      if (row.healthy === input.healthy) return describe(row)
      const [next] = yield* call.tx.update(installations).set({ healthy: input.healthy })
        .where(eq(installations.id, row.id)).returning()
      yield* record(
        call,
        next,
        "health",
        row.revision,
        input.healthy ? "Ready" : "Unavailable",
        input.healthy ? "allow" : "deny"
      )
      return describe(next)
    }
    if (input.action === "purge") {
      if (row.status !== "removed" || input.id !== row.id) return yield* new Conflict()
      // The delete trigger removes delivery evidence as well as the local documents.
      if (yield* pendingRemoval(call.tx, row.id)) return yield* new Conflict()
      yield* retireStorage(call.tx, { app: row.id }, call.now)
      yield* record(call, row, "purge", row.revision)
      yield* call.tx.delete(installations).where(eq(installations.id, row.id))
      return describe(row)
    }
    return describe(
      yield* change(call, row.id, input.action === "lock" ? input : { action: input.action, revision: row.revision })
    )
  }
  const [pending] = yield* call.tx.select().from(operations).where(
    input.action === "enroll" ?
      eq(operations.installation, input.id) :
      eq(operations.operation, input.operation)
  )
  if (!pending) return yield* new Conflict()
  const [row] = yield* call.tx.select().from(installations).where(eq(installations.id, pending.installation)).for(
    "update"
  )
  if (!row || row.revision !== pending.revision) return yield* new Conflict()
  const where = eq(operations.operation, pending.operation)
  const isStatic = pending.release.manifest.profile === "static"
  if (input.action === "enroll") {
    if (isStatic) return yield* new Invalid()
    if (pending.credential) return yield* new Conflict()
    if (sha256Base64Url(input.token) !== pending.token) return yield* new Unauthorized()
    const credential = opaqueToken()
    yield* call.tx.update(operations).set({ credential: sha256Base64Url(credential) }).where(where)
    yield* record(call, row, "enroll", row.revision)
    return { credential }
  }
  if (input.action === "progress") {
    if (input.step < 1 || input.step > 3 || input.step > pending.step + 1 || input.step < pending.step) {
      return yield* new Conflict()
    }
    yield* call.tx.update(operations).set({ step: input.step }).where(where)
    if (input.step !== pending.step) {
      yield* record(call, row, "progress", row.revision, pending.operation + " step " + input.step)
    }
    return { step: input.step }
  }
  const success = input.action === "activate"
  if (success && (pending.step !== 3 || (isStatic ? pending.credential !== null : !pending.credential))) {
    return yield* new Conflict()
  }
  yield* call.tx.delete(operations).where(where)
  if (!success) {
    yield* record(call, row, "fail", row.revision, "Deployment failed", "deny")
    // Only an unactivated reservation can be released. A reinstall still owns its retained data.
    if (row.status === "provisioning") yield* call.tx.delete(installations).where(eq(installations.id, row.id))
    return describe(row)
  }
  const [next] = yield* call.tx.update(installations).set(
    {
      revision: row.revision + 1,
      credential: pending.credential,
      release: pending.release,
      digest: pending.digest,
      origin: pending.origin,
      grants: pending.grants,
      status: "active",
      healthy: true
    }
  ).where(eq(installations.id, row.id)).returning()
  if (!next) return yield* new Conflict()
  yield* record(
    call,
    next,
    input.action,
    row.revision,
    pending.digest,
    "allow"
  )
  return describe(next)
})
