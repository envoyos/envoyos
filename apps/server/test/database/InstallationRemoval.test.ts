/**
 * Removing an installed app, installing it again, and purging what it left behind.
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { memories } from "@envoyos/agents/library/Schema"
import { indexes } from "@envoyos/ai/context/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { revisions } from "@envoyos/events/Schema"
import { guests, invitations, workspaceGrants } from "@envoyos/identity/access/Schema"
import { RequestContext } from "@envoyos/identity/Contract"
import { families, sessions, vault } from "@envoyos/identity/Schema"
import { inbox } from "@envoyos/notifications/Schema"
import { GuestId, ObjectId, type PrincipalId } from "@envoyos/sdk/Identifiers"
import { overrides } from "@envoyos/settings/Schema"
import { lookup } from "@envoyos/storage/Objects"
import { blobs, nativeObjects, objects, uploads } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq, inArray } from "drizzle-orm"
import { Effect, Ref } from "effect"
import { randomUUID } from "node:crypto"

import { purges } from "../../src/modules/retention/Purges.ts"
import { deployment, publisher } from "../fixtures/Deployment.ts"
import { Postgres } from "../setup/Postgres.ts"

/** Tables that name an app without a cascade from its installation and keep its rows after a purge. */
const keptOnPurge: Readonly<Record<string, string>> = {
  "ai.requests": "the owner's spend history, bounded by the usage window",
  "ai.usage_days": "the owner's spend history, bounded by the usage window",
  "core.authorization_codes": "expires within minutes, and identity.expired prunes it",
  "core.installation_history": "the owner's audit of the installation",
  "core.invitations": "workflow runs name the grant, and invitations expire",
  "events.outbox": "subscribers may still hold its events, and the activity window prunes them",
  "events.publications": "cascades from its outbox event",
  "mcp.grants": "cascades from the app's integration bindings",
  "search.documents": "the installation's delete trigger withdraws them",
  "search.embedding_queue": "cascades from its search document",
  "search.embeddings": "cascades from its search document",
  "search.links": "cascades from its search document",
  "storage.handoffs": "expires within a day, and storage.handoffs prunes it",
  "workflows.runs": "the owner's run history, bounded by the runs window",
  "workflows.schedule_changes": "the queue that removes a deleted installation's schedules",
  "workflows.schedules": "reconciliation marks them deleted after the installation goes, and retention prunes them"
}

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

/**
 * Journal and Tasks installed, then Journal removed. Journal leaves files for the owner and a guest, a native object,
 * a pending upload and a guest's grant and session; Tasks keeps a file and a native object of its own. Each `file`
 * is a lookup that finds the file while it is stored.
 */
const removed = Effect.gen(function*() {
  const context = yield* deployment
  const { db, actor, run, install, transaction } = context
  const release = publisher("journal", true)("1.0.0")
  const journal = yield* install(release)
  const tasks = yield* install(publisher("tasks")("1.0.0"))
  const file = Effect.fnUntraced(function*(app: string, owner: PrincipalId) {
    const id = ObjectId.make(randomUUID())
    const contents = { app, owner, bytes: 10, sha256: sha256Hex("test"), createdAt: 1 }
    yield* db.insert(blobs).values({ ...contents, id, location: "local", key: randomUUID() })
    yield* db.insert(objects).values({
      ...contents,
      name: "note.txt",
      mediaType: "text/plain",
      id,
      rootId: id,
      version: 1,
      blobId: id
    })

    return transaction(Effect.gen(function*() {
      const tx = yield* CurrentTransaction
      const { now } = yield* RequestContext

      return yield* lookup(tx, { app, owner }, id, now)
    }))
  })
  const guest = GuestId.make(randomUUID())
  const files = {
    retained: yield* file(journal.id, actor.id),
    guest: yield* file(journal.id, guest),
    peer: yield* file(tasks.id, actor.id)
  }
  yield* db.insert(nativeObjects).values([
    { app: journal.id, owner: guest, key: "notes/1", bytes: 4, reservedAt: 0 },
    { app: tasks.id, owner: actor.id, key: "notes/1", bytes: 4, reservedAt: 0 }
  ])
  const transfer = randomUUID()
  yield* db.insert(uploads).values({
    id: transfer,
    app: journal.id,
    owner: actor.id,
    principal: actor.id,
    name: "draft.txt",
    bytes: 5,
    sha256: sha256Hex("draft"),
    mediaType: "text/plain",
    objectId: ObjectId.make(randomUUID()),
    keyDigest: randomUUID(),
    requestDigest: randomUUID(),
    temporary: false,
    location: "local",
    key: randomUUID(),
    partSize: 5,
    createdAt: 1,
    expiresAt: 5000,
    state: "pending"
  })
  const reader = GuestId.make(randomUUID())
  const invitation = randomUUID()
  const guestFamily = randomUUID()
  const guestSession = randomUUID()
  yield* db.insert(guests).values({ id: reader })
  yield* db.insert(invitations).values({
    id: invitation,
    owner: actor.id,
    label: "Reader",
    app: journal.id,
    role: "reader",
    workspace: "family",
    guestId: reader,
    redeemUntil: 5000,
    expires: 5000
  })
  yield* db.insert(workspaceGrants).values({
    id: invitation,
    issuer: actor.id,
    guest: reader,
    installation: journal.id,
    workspace: "demo",
    actions: ["entries.read"],
    tester: false,
    expires: 5000,
    revision: 1
  })
  yield* db.insert(families).values({
    id: guestFamily,
    digest: randomUUID(),
    subject: randomUUID(),
    kind: "guest",
    verified: 1,
    expires: 5000
  })
  yield* db.insert(sessions).values({
    digest: guestSession,
    family: guestFamily,
    host: "journal.os.localhost",
    app: journal.id,
    workspaceGrant: invitation
  })

  yield* run({ action: "disable", slug: "journal", revision: 1 })
  yield* run({ action: "remove", slug: "journal", revision: 2 })

  return { ...context, release, journal, tasks, guest, files, transfer, guestSession }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installation removal", (it) => {
  it.effect("installs a removed app again under its id with a new credential and its files", () =>
    inRuntime(Effect.gen(function*() {
      const { install, release, journal, files } = yield* removed

      const restored = yield* install(release)

      assert.strictEqual(restored.id, journal.id)
      assert.notStrictEqual(restored.credential, journal.credential)
      assert.isDefined(yield* files.retained)
    })))

  it.effect("refuses to purge while storage cleanup is pending", () =>
    inRuntime(Effect.gen(function*() {
      const { run, cleanupPending, journal, files } = yield* removed

      yield* Ref.set(cleanupPending, true)

      assert.containsSubset(yield* run({ action: "doctor", slug: "journal" }), { cleanupPending: true })
      yield* run({ action: "purge", id: journal.id, slug: "journal", revision: 3 }).pipe(
        expectFailure({ _tag: "Conflict" })
      )
      assert.isDefined(yield* files.retained)
    })))

  it.effect("refuses to purge a removed app under another app's id", () =>
    inRuntime(Effect.gen(function*() {
      const { run, tasks, files } = yield* removed

      yield* run({ action: "purge", id: tasks.id, slug: "journal", revision: 3 }).pipe(
        expectFailure({ _tag: "Conflict" })
      )
      assert.isDefined(yield* files.retained)
    })))

  it.effect("purges the app's files, native objects and uploads but not another app's", () =>
    inRuntime(Effect.gen(function*() {
      const { db, actor, run, journal, tasks, guest, files, transfer } = yield* removed

      yield* run({ action: "purge", id: journal.id, slug: "journal", revision: 3 })

      assert.isUndefined(yield* files.retained)
      assert.isUndefined(yield* files.guest)
      assert.isDefined(yield* files.peer)
      const retired = yield* db.select({ owner: blobs.owner }).from(blobs).where(
        and(eq(blobs.app, journal.id), eq(blobs.deletedAt, 1234))
      )
      assert.sameMembers(retired.map(({ owner }) => owner), [actor.id, guest])
      const native = yield* db.select({ app: nativeObjects.app }).from(nativeObjects).where(
        inArray(nativeObjects.app, [journal.id, tasks.id])
      )
      assert.deepStrictEqual(native, [{ app: tasks.id }])
      const [upload] = yield* db.select().from(uploads).where(eq(uploads.id, transfer))
      assert.strictEqual(upload.state, "aborted")
    })))

  it.effect("purges the app's guest grants and guest sessions", () =>
    inRuntime(Effect.gen(function*() {
      const { db, run, journal, guestSession } = yield* removed

      yield* run({ action: "purge", id: journal.id, slug: "journal", revision: 3 })

      assert.isEmpty(
        yield* db.select({ id: workspaceGrants.id }).from(workspaceGrants).where(
          eq(workspaceGrants.installation, journal.id)
        )
      )
      assert.isEmpty(
        yield* db.select({ digest: sessions.digest }).from(sessions).where(eq(sessions.digest, guestSession))
      )
    })))

  it.effect("purges the app's rows that no installation cascade removes, and not another app's", () =>
    inRuntime(Effect.gen(function*() {
      const { db, actor, run, journal, tasks } = yield* removed
      const secret = (service: string) => ({
        id: randomUUID(),
        owner: actor.id,
        service,
        purpose: "test",
        version: "1",
        ciphertext: "sealed"
      })
      const memory = (app: string, reference: string) => ({
        owner: actor.id,
        environment: "production" as const,
        revision: 1,
        updated: 1,
        app,
        reference,
        confirmed: true,
        metadata: {} as typeof memories.$inferInsert["metadata"]
      })
      const [byId, bySlug, peer, appKey] = [secret("memory"), secret("memory"), secret("memory"), secret(journal.id)]
      yield* db.insert(vault).values([byId, bySlug, peer, appKey])
      yield* db.insert(memories).values([
        memory(journal.id, byId.id),
        memory("journal", bySlug.id),
        memory(tasks.id, peer.id)
      ])
      yield* db.insert(inbox).values({
        owner: actor.id,
        app: journal.id,
        category: "updates",
        groupKey: "entry",
        content: {} as typeof inbox.$inferInsert["content"],
        updated: 1
      })
      yield* db.insert(revisions).values({ app: journal.id, resource: "entry", resourceId: "1", revision: 1 })
      yield* db.insert(indexes).values({
        owner: actor.id,
        environment: "production",
        app: journal.id,
        created: 1,
        model: "test",
        active: true,
        config: {} as typeof indexes.$inferInsert["config"]
      })
      yield* db.insert(overrides).values({
        owner: actor.id,
        key: "timezone",
        scope: "application",
        target: journal.id,
        version: 1,
        revision: 1,
        value: "UTC"
      })
      yield* db.insert(blockedCapabilities).values({ app: journal.id, capability: "search" })

      yield* run({ action: "purge", id: journal.id, slug: "journal", revision: 3 })

      const left = yield* db.select({ app: memories.app }).from(memories)
      assert.deepStrictEqual(left, [{ app: tasks.id }])
      const keys = yield* db.select({ id: vault.id }).from(vault).where(
        inArray(vault.id, [byId.id, bySlug.id, peer.id, appKey.id])
      )
      assert.deepStrictEqual(keys, [{ id: peer.id }])
      assert.isEmpty(yield* db.select().from(inbox).where(eq(inbox.app, journal.id)))
      assert.isEmpty(yield* db.select().from(revisions).where(eq(revisions.app, journal.id)))
      assert.isEmpty(yield* db.select().from(indexes).where(eq(indexes.app, journal.id)))
      assert.isEmpty(yield* db.select().from(overrides).where(eq(overrides.target, journal.id)))
      assert.isEmpty(yield* db.select().from(blockedCapabilities).where(eq(blockedCapabilities.app, journal.id)))
    })))

  it.effect("purges or keeps for a reason every table that names an app without a cascade", () =>
    inRuntime(Effect.gen(function*() {
      const sql = yield* PgClient.PgClient

      // A column names an app by these names. A foreign key that cascades from the installation, or from a row that
      // does, removes it with the installation.
      const named = yield* sql<{ name: string }>`
        WITH RECURSIVE cascaded(oid) AS (
          SELECT 'core.installations'::regclass::oid
          UNION SELECT k.conrelid FROM pg_constraint k JOIN cascaded ON k.confrelid = cascaded.oid
            WHERE k.contype = 'f' AND k.confdeltype = 'c'
        )
        SELECT DISTINCT n.nspname || '.' || c.relname AS name
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
          AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'metadata', 'alpha', 'beta', 'demo')
          AND a.attname IN ('app', 'installation', 'caller', 'paused_apps')
          AND c.oid NOT IN (SELECT oid FROM cascaded)
        ORDER BY 1
      `
      const purged = new Set(purges.flatMap(({ tables }) => tables))

      assert.deepStrictEqual(
        named.map(({ name }) => name).filter((name) => !purged.has(name)),
        Object.keys(keptOnPurge).sort()
      )
    })))

  it.effect("gives a purged app a new id and refuses its old apply", () =>
    inRuntime(Effect.gen(function*() {
      const { run, install, release, journal } = yield* removed

      yield* run({ action: "purge", id: journal.id, slug: "journal", revision: 3 })

      yield* run(journal.apply).pipe(expectFailure({ _tag: "Conflict" }))
      assert.notStrictEqual((yield* install(release)).id, journal.id)
    })))
})
