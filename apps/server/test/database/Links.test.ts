/**
 * Links between installed records: each projection replaces its links under the revision guard, and `links.read`
 * answers only the owner, for an app the owner granted it, from sources that may index search.
 */
import { assert, layer } from "@effect/vitest"
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect, type Schema } from "effect"
import { randomUUID } from "node:crypto"

import { project } from "../../src/modules/workspace/InstalledSearch.ts"
import { installedBacklinks } from "../../src/modules/workspace/Links.ts"
import { journalSession, seedDataApp } from "../fixtures/InstalledSession.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const asActor = (actor: Actor) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Database, (db) => db.transaction((tx) => inRequest(tx, actor)(work)))

// Tasks holds an entry that links to Journal's entry `e1`, so Journal asks who links to `e1`.
const linkedApps = Effect.gen(function*() {
  const journal = yield* seedDataApp("journal")
  const tasks = yield* seedDataApp("tasks", journal.owner)
  const owner = asActor(journal.actor)
  const target = { app: journal.installation.slug, kind: "entry", id: "e1" }
  const entry = (revision: number, relations: ReadonlyArray<string>): Schema.Json => ({
    kind: "entry",
    id: "t1",
    revision,
    title: "Call the bank",
    text: "",
    path: "/tasks/t1",
    deleted: false,
    links: relations.map((relation) => ({ relation, target }))
  })
  const projectTask = (revision: number, relations: ReadonlyArray<string>) =>
    owner(project(tasks.installation, "entry", entry(revision, relations)))
  const page = (query: Schema.Json, actor: Actor = journal.actor) =>
    asActor(actor)(installedBacklinks(journal.installation, "entry", query))
  const sources = (actor?: Actor) => page({ id: "e1" }, actor).pipe(Effect.map(({ items }) => items))

  // The owner lets Journal search Tasks' entries, which is what lets it read their titles.
  const searchTasks = Effect.gen(function*() {
    const db = journal.db
    const { release, grants } = journal.installation
    const { capabilities } = release.manifest
    const manifest = {
      ...release.manifest,
      capabilities: { ...capabilities, optional: [...capabilities.optional, "search.query"] },
      uses: [{ app: tasks.installation.slug, purpose: "Find tasks", required: false, search: ["entry"] }]
    }
    yield* db.update(installations).set({ release: { ...release, manifest }, grants: [...grants, "search.query"] })
      .where(eq(installations.id, journal.installation.id))
    yield* db.insert(appLinks).values({
      caller: journal.installation.id,
      provider: tasks.installation.slug,
      publisher: tasks.installation.publisher,
      kind: "search",
      name: "entry",
      version: 0,
      state: "granted",
      grantedAt: 0
    })
  })

  return { journal, tasks, projectTask, page, sources, searchTasks }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Links", (it) => {
  it.effect("removes a backlink when a newer revision drops the link", () =>
    inRuntime(Effect.gen(function*() {
      const { tasks, projectTask, sources, searchTasks } = yield* linkedApps
      yield* searchTasks

      yield* projectTask(1, ["mention"])
      assert.deepStrictEqual(yield* sources(), [{
        source: { app: tasks.installation.slug, kind: "entry", id: "t1" },
        relation: "mention",
        title: "Call the bank"
      }])

      yield* projectTask(2, [])
      assert.deepStrictEqual(yield* sources(), [])
    })))

  it.effect("keeps a removed link out when an older revision arrives late", () =>
    inRuntime(Effect.gen(function*() {
      const { projectTask, sources } = yield* linkedApps

      yield* projectTask(1, ["mention"])
      yield* projectTask(2, [])
      yield* projectTask(1, ["mention"])

      assert.deepStrictEqual(yield* sources(), [])
    })))

  it.effect("hides the links of a source app blocked from search", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const { tasks, projectTask, sources } = yield* linkedApps

      yield* projectTask(1, ["mention"])
      assert.lengthOf(yield* sources(), 1)

      yield* db.insert(blockedCapabilities).values({ app: tasks.installation.id, capability: "search" })
      assert.deepStrictEqual(yield* sources(), [])
    })))

  it.effect("names another app's source without its title unless the owner lets the caller search it", () =>
    inRuntime(Effect.gen(function*() {
      const { tasks, projectTask, sources, searchTasks } = yield* linkedApps
      const source = { app: tasks.installation.slug, kind: "entry", id: "t1" }

      yield* projectTask(1, ["mention"])
      assert.deepStrictEqual(yield* sources(), [{ source, relation: "mention", title: "" }])

      yield* searchTasks
      assert.deepStrictEqual(yield* sources(), [{ source, relation: "mention", title: "Call the bank" }])
    })))

  it.effect("hides another app's links while the apps kill switch blocks either app", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const { journal, tasks, projectTask, sources } = yield* linkedApps

      yield* projectTask(1, ["mention"])
      const block = (app: string) => db.insert(blockedCapabilities).values({ app, capability: "apps" })

      yield* block(tasks.installation.id)
      assert.deepStrictEqual(yield* sources(), [])
      yield* db.delete(blockedCapabilities).where(eq(blockedCapabilities.app, tasks.installation.id))

      yield* block(journal.installation.id)
      assert.deepStrictEqual(yield* sources(), [])
    })))

  it.effect("refuses a guest", () =>
    inRuntime(Effect.gen(function*() {
      const { projectTask, sources } = yield* linkedApps

      yield* projectTask(1, ["mention"])

      yield* expectFailure(
        sources({ kind: "guest", id: GuestId.make(randomUUID()), fresh: true }),
        { _tag: "Forbidden" }
      )
    })))

  it.effect("pages backlinks in order and continues from the cursor", () =>
    inRuntime(Effect.gen(function*() {
      const { projectTask, page } = yield* linkedApps

      yield* projectTask(1, ["mention", "blocker"])

      const first = yield* page({ id: "e1", limit: 1 })
      assert.deepStrictEqual(first.items.map((item) => item.relation), ["blocker"])
      assert.isDefined(first.cursor)

      const second = yield* page({ id: "e1", limit: 1, cursor: first.cursor! })
      assert.deepStrictEqual(second.items.map((item) => item.relation), ["mention"])
      assert.isUndefined(second.cursor)

      yield* expectFailure(page({ id: "e1", cursor: "elsewhere" }), { _tag: "Invalid" })
    })))

  it.effect("denies an app the owner has not granted links.read", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const { journal, tasks, post, token } = yield* journalSession
      const release = journal.installation.release
      const { capabilities } = release.manifest
      const declared: Installation["release"] = {
        ...release,
        manifest: {
          ...release.manifest,
          capabilities: { ...capabilities, optional: [...capabilities.optional, "links.read"] }
        }
      }
      const grant = (grants: ReadonlyArray<string>) =>
        db.update(installations).set({ release: declared, grants: [...grants] }).where(
          eq(installations.id, journal.installation.id)
        )
      const read = { _tag: "Data", token, operation: "links.read", resource: "entry", payload: { id: "e1" } }

      yield* asActor(journal.actor)(project(tasks.installation, "entry", {
        kind: "entry",
        id: "t1",
        revision: 1,
        title: "Call the bank",
        text: "",
        path: "/tasks/t1",
        deleted: false,
        links: [{ relation: "mention", target: { app: journal.installation.slug, kind: "entry", id: "e1" } }]
      }))

      yield* grant(journal.installation.grants)
      assert.containsSubset(yield* post(read), { _tag: "Data", allowed: false, value: null })

      yield* grant([...journal.installation.grants, "links.read"])
      assert.containsSubset(yield* post(read), {
        _tag: "Data",
        allowed: true,
        value: { items: [{ source: { app: tasks.installation.slug, kind: "entry", id: "t1" }, relation: "mention" }] }
      })
    })))
})
