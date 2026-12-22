/**
 * App search: `search.query` answers only the owner, from the caller's own kinds and the kinds the owner granted it
 * through current search links, and refuses an answer when access changed during the search.
 */
import { assert, layer } from "@effect/vitest"
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect, type Schema } from "effect"
import { randomUUID } from "node:crypto"

import { installedSearch } from "../../src/modules/workspace/AppSearch.ts"
import { project } from "../../src/modules/workspace/InstalledSearch.ts"
import { journalSession } from "../fixtures/InstalledSession.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const asActor = (actor: Actor) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Database, (db) => db.transaction((tx) => inRequest(tx, actor)(work)))

// Journal may search Tasks' entries once the owner grants the link. Each app holds one entry about the bank.
const searchingApps = Effect.gen(function*() {
  const db = yield* Database
  const session = yield* journalSession
  const { journal, tasks } = session
  const release = journal.installation.release
  const { capabilities } = release.manifest
  const caller: Installation = {
    ...journal.installation,
    grants: [...journal.installation.grants, "search.query"],
    release: {
      ...release,
      manifest: {
        ...release.manifest,
        uses: [{ app: tasks.installation.slug, purpose: "Find tasks", required: false, search: ["entry"] }],
        capabilities: { ...capabilities, optional: [...capabilities.optional, "search.query"] }
      }
    }
  }
  yield* db.update(installations).set({ release: caller.release, grants: caller.grants }).where(
    eq(installations.id, caller.id)
  )

  const owner = asActor(journal.actor)
  const entry = (id: string, title: string): Schema.Json => ({
    kind: "entry",
    id,
    revision: 1,
    title,
    text: "",
    path: "/" + id,
    deleted: false
  })
  yield* owner(project(caller, "entry", entry("j1", "Bank statement")))
  yield* owner(project(tasks.installation, "entry", entry("t1", "Call the bank")))

  const grant = db.insert(appLinks).values({
    caller: caller.id,
    provider: tasks.installation.slug,
    publisher: tasks.installation.publisher,
    kind: "search",
    name: "entry",
    version: 0,
    state: "granted",
    grantedAt: 1
  })

  // Runs between the access read before the search and the one after it.
  let during: Effect.Effect<void> = Effect.void
  const cache = ReadCache.of({
    read: (_key, _schema, load) => Effect.andThen(Effect.suspend(() => during), load),
    stats: Effect.die("unused")
  })
  const between = (work: Effect.Effect<unknown, unknown>) => {
    during = Effect.asVoid(Effect.orDie(work))
  }
  const find = (payload: Schema.Json, actor: Actor = journal.actor) =>
    asActor(actor)(installedSearch(caller, "*", payload)).pipe(
      Effect.flatten,
      Effect.provideService(ReadCache, cache)
    )
  const found = (payload: Schema.Json) =>
    find(payload).pipe(Effect.map(({ items }) => items.map(({ reference }) => reference.app + "/" + reference.id)))

  return { ...session, caller, grant, between, find, found }
})

layer(Postgres.layer, { timeout: "90 seconds" })("App search", (it) => {
  it.effect("refuses a kind the owner has not granted", () =>
    inRuntime(Effect.gen(function*() {
      const { tasks, grant, find } = yield* searchingApps
      const named = { query: "bank", kinds: [{ app: tasks.installation.slug, kind: "entry" }] }

      yield* find(named).pipe(expectFailure({ _tag: "Forbidden" }))

      yield* grant
      assert.lengthOf((yield* find(named)).items, 1)
    })))

  it.effect("answers through the installed session with only the caller's own and granted kinds", () =>
    inRuntime(Effect.gen(function*() {
      const { journal, tasks, grant, post, token } = yield* searchingApps
      const query = { _tag: "Data", token, operation: "search.query", resource: "*", payload: { query: "bank" } }
      const found = Effect.map(post(query), (reply) => {
        if (reply._tag !== "Data" || !reply.allowed) return assert.fail("Expected an allowed search")
        const { items } = reply.value as { items: ReadonlyArray<{ reference: { app: string; id: string } }> }

        return items.map(({ reference }) => reference.app + "/" + reference.id).sort()
      })

      assert.deepStrictEqual(yield* found, [journal.installation.slug + "/j1"])

      yield* grant
      assert.deepStrictEqual(yield* found, [journal.installation.slug + "/j1", tasks.installation.slug + "/t1"])
    })))

  it.effect("refuses an answer when the owner revokes the link during the search", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const { caller, grant, between, find } = yield* searchingApps

      yield* grant
      between(
        db.update(appLinks).set({ state: "revoked", revision: 2, revokedAt: 2 }).where(eq(appLinks.caller, caller.id))
      )

      yield* find({ query: "bank" }).pipe(expectFailure({ _tag: "Conflict" }))
    })))

  it.effect("skips a source app blocked from search", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const { journal, tasks, grant, found } = yield* searchingApps

      yield* grant
      assert.include(yield* found({ query: "bank" }), tasks.installation.slug + "/t1")

      yield* db.insert(blockedCapabilities).values({ app: tasks.installation.id, capability: "search" })
      assert.deepStrictEqual(yield* found({ query: "bank" }), [journal.installation.slug + "/j1"])
    })))

  it.effect("refuses a guest", () =>
    inRuntime(Effect.gen(function*() {
      const { grant, find } = yield* searchingApps

      yield* grant
      yield* find({ query: "bank" }, { kind: "guest", id: GuestId.make(randomUUID()), fresh: true }).pipe(
        expectFailure({ _tag: "Forbidden" })
      )
    })))
})
