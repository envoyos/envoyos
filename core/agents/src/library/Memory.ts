/**
 * Explicitly confirmed memories with encrypted bodies, expiry and revision checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { authority, deployment, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import type { action, memory } from "@envoyos/protocol/Library"
import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm"
import { Clock, Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { memories } from "./Schema.ts"

const ownerScope = (actor: Principal, environment: typeof memories.$inferSelect.environment) =>
  and(eq(memories.owner, actor.owner), eq(memories.environment, environment))

const alive = (now: number) => or(isNull(memories.expires), gt(memories.expires, now))

const remove = Effect.fnUntraced(function*(tx: Transaction, rows: ReadonlyArray<typeof memories.$inferSelect>) {
  if (!rows.length) return

  yield* tx.delete(memories).where(inArray(memories.id, rows.map((row) => row.id)))
  yield* tx.delete(vault).where(and(eq(vault.service, "memory"), inArray(vault.id, rows.map((row) => row.reference))))
})

/**
 * Remove expired content and the corresponding encryption records in one transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const purge = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const environment = yield* deployment

  yield* db.transaction((tx) => Effect.gen(function*() {
    const expired = yield* tx.select().from(memories).where(
      and(eq(memories.environment, environment), lte(memories.expires, now))
    ).limit(100).for("update", { skipLocked: true })

    yield* remove(tx, expired)
  }))
})

/**
 * Editing an inferred memory resets its approval. Only the owner may author personal records.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const save = Effect.fn("Memory.save")(function*(actor: Principal, input: typeof memory.Type) {
  yield* fresh(actor)

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment
  const { content, id, revision, ...metadata } = input
  const targeted = !["personal", "application", "semantic"].includes(input.scope)

  if (!actor.apps.includes(input.app) || targeted !== Boolean(input.target)) return yield* reject("Invalid")
  if (["working", "conversation"].includes(input.scope) && !input.expires) return yield* reject("Invalid")

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, actor, now)

    if (input.expires !== undefined && input.expires <= now) return yield* reject("Invalid")

    const [previous] = id
      ? yield* tx.select().from(memories).where(
        and(ownerScope(actor, environment), eq(memories.id, id), alive(now))
      ).for("update")
      : []

    if (id && !previous || revision !== (previous?.revision ?? 0)) return yield* reject("Conflict")

    const identifier = previous?.id ?? randomUUID()
    const encrypted = Redacted.make(content)
    const reference = previous?.reference ?? (yield* asPrincipal(credentials.store("memory", identifier, encrypted)))

    if (previous) yield* asPrincipal(credentials.replace(reference, "memory", identifier, encrypted))

    const record = {
      id: identifier,
      owner: actor.owner,
      environment,
      reference,
      app: input.app,
      metadata,
      confirmed: !input.inferred,
      updated: now,
      revision: revision + 1,
      expires: input.expires ?? null
    }

    if (previous) yield* tx.update(memories).set(record).where(eq(memories.id, identifier))
    else yield* tx.insert(memories).values(record)

    yield* asPrincipal(audit("memory.save", identifier))

    return { id: identifier, revision: record.revision, confirmed: record.confirmed }
  }))
})

/**
 * Approve, pin or erase exactly the version the owner reviewed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Memory.change")(function*(actor: Principal, id: string, input: typeof action.Type) {
  yield* fresh(actor)

  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, actor, now)
    const [row] = yield* tx.select().from(memories).where(
      and(ownerScope(actor, environment), eq(memories.id, id), eq(memories.revision, input.revision), alive(now))
    ).for("update")

    if (!row) return yield* reject("Conflict")

    if (input.action === "delete") yield* remove(tx, [row])
    else {
      yield* tx.update(memories).set({
        revision: row.revision + 1,
        updated: now,
        ...input.action === "confirm"
          ? { confirmed: true }
          : { metadata: { ...row.metadata, pinned: input.action === "pin" } }
      }).where(eq(memories.id, id))
    }

    yield* asPrincipal(audit("memory." + input.action, id))

    return { id, action: input.action }
  }))
})

/**
 * Select only live, confirmed context for the current target. Exports require fresh owner verification.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const read = Effect.fn("Memory.read")(function*(actor: Principal, scope?: {
  app: string
  agent?: string
  run?: string
  project?: string
  conversation?: string
}) {
  if (!scope) yield* fresh(actor)
  if (scope && !actor.apps.includes(scope.app)) return yield* reject("Denied")

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, actor, now)
    const rows = yield* tx.select().from(memories).where(
      and(
        ownerScope(actor, environment),
        alive(now),
        scope ? and(eq(memories.app, scope.app), eq(memories.confirmed, true)) : undefined
      )
    ).orderBy(desc(memories.updated), memories.id).for("share")

    const selected = scope ?
      rows.filter(({ metadata }) => {
        switch (metadata.scope) {
          case "agent":
            return metadata.target === scope.agent
          case "working":
          case "episodic":
            return metadata.target === scope.run
          case "conversation":
            return metadata.target === scope.conversation
          case "project":
            return metadata.target === scope.project
          default:
            return true
        }
      }).sort((a, b) => Number(b.metadata.pinned) - Number(a.metadata.pinned)).slice(0, 32) :
      rows

    return yield* Effect.forEach(
      selected,
      Effect.fnUntraced(function*(row) {
        const content = yield* asPrincipal(
          credentials.use(row.reference, "memory", row.id, (secret) => Effect.succeed(Redacted.value(secret)))
        )

        return { ...row.metadata, id: row.id, revision: row.revision, confirmed: row.confirmed, content }
      })
    )
  }))
})

/**
 * Operators can inspect memory state without opening any vault entries.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inventory = Effect.fn("Memory.inventory")(function*(actor: Principal) {
  yield* fresh(actor)

  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis

  return yield* db.select({
    id: memories.id,
    app: memories.app,
    scope: sql<string>`${memories.metadata}->>'scope'`,
    category: sql<string>`${memories.metadata}->>'category'`,
    confirmed: memories.confirmed,
    revision: memories.revision
  }).from(memories).where(and(ownerScope(actor, environment), alive(now))).orderBy(desc(memories.updated), memories.id)
})
