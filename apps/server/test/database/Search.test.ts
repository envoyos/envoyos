import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { search, upsert } from "@envoyos/search/Documents"
import type { Provider, RecordInput, Viewer } from "@envoyos/search/Providers"
import { activate, diagnostics, rebuild } from "@envoyos/search/Rebuild"
import { ConfigProvider, Effect, Layer } from "effect"

import { Postgres } from "../setup/Postgres.ts"

const viewer: Viewer = { owner: "owner", audience: "owner", environment: "test", grantRevision: "1" }
const local = ReadCache.layer.pipe(
  Layer.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])
)
const provider = (app: string, rows: Array<RecordInput>, granted: () => boolean = () => true): Provider => ({
  app,
  kind: "file",
  route: "/" + app + "/files",
  enumerate: (cursor, limit) => Effect.sync(() => rows.filter((row) => row.id > (cursor ?? "")).slice(0, limit)),
  resolve: (_, id) => Effect.sync(() => granted() ? rows.find((row) => row.id === id) : undefined)
})
const file = (id: string, title: string, owner = "owner"): RecordInput => ({
  id,
  owner,
  title,
  revision: 1,
  text: title + " record"
})

layer(Postgres.layer, { timeout: "90 seconds" })("Search", (it) => {
  it.effect("resumes model coverage without mixing distances and excludes unrelated documents", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const corpus = provider("library", [
          file("1", "Invoice"),
          file("2", "Bill"),
          file("3", "Garden"),
          file("4", "Novel")
        ])
        yield* rebuild([corpus])
        const titles = (term: string, semantic = true) =>
          search([corpus], viewer, term, { semantic }).pipe(Effect.map((r) => r.items.map((item) => item.title)))
        assert.deepStrictEqual(yield* titles("Invoice", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("Invoice"), ["Invoice", "Bill"])
        assert.deepStrictEqual(yield* titles("invo", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("invoicce", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("book"), [])
        const first = yield* rebuild([corpus], "fixture-v2", 2, 1)
        assert.strictEqual(first.processed, 2)
        assert.strictEqual((yield* Effect.flip(activate("fixture-v2")))._tag, "SearchError")
        assert.strictEqual((yield* diagnostics()).activeModel, "fixture-v1")
        const invalid = { ...corpus, enumerate: () => Effect.succeed([file("3", "x".repeat(1025))]) }
        assert.strictEqual((yield* Effect.flip(rebuild([invalid], "fixture-v2", 2)))._tag, "SearchError")
        assert.strictEqual((yield* diagnostics()).failed, 1)
        const finished = yield* rebuild([corpus], "fixture-v2", 2, 2)
        assert.strictEqual(finished.processed, 4)
        assert.strictEqual(finished.phase, "complete")
        const active = yield* activate("fixture-v2")
        assert.strictEqual(active.dimension, 5)
        assert.strictEqual(active.failed, 0)
        assert.strictEqual(active.covered, active.documents)
        assert.deepStrictEqual(yield* titles("book"), ["Novel"])
        assert.deepStrictEqual((yield* search([corpus], viewer, "book", { semanticApps: [] })).items, [])
        assert.deepStrictEqual(yield* titles("Invoice"), ["Invoice", "Bill"])
        assert.strictEqual((yield* activate("fixture-v1")).activeModel, "fixture-v1")
        const stale = Array.from({ length: 45 }, (_, index) => file(String(100 + index), "Archived"))
        const source = provider("archive", stale)
        yield* rebuild([source])
        stale.splice(0, 44)
        assert.strictEqual((yield* search([source], viewer, "Archived", { limit: 1 })).items[0]?.id, "144")
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("checks each grant on cache hits and keeps deleted IDs isolated by app", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      let granted = true
      const rows = [file("same", "Private receipt"), file("visitor", "Visitor receipt", "guest")]
      const alpha = provider("alpha", rows, () => granted)
      const beta = provider("beta", [file("same", "Other receipt")])
      const guest: Viewer = { ...viewer, owner: "guest", audience: "guest" }
      yield* rebuild([alpha, beta], "fixture-v1", 2, 5)
      const lookup = (who: Viewer) => search([alpha], who, "invoice")
      assert.strictEqual((yield* lookup(viewer)).items[0]?.title, "Private receipt")
      assert.strictEqual((yield* lookup(guest)).items[0]?.title, "Visitor receipt")

      granted = false
      assert.deepStrictEqual(yield* lookup(viewer), { items: [], count: 0 })
      assert.deepStrictEqual(yield* lookup(guest), { items: [], count: 0 })
      const cache = yield* ReadCache
      assert.isAtLeast((yield* cache.stats).hits, 2)
      granted = true

      const [removed] = rows.splice(0, 1)
      yield* rebuild([alpha, beta], "fixture-v1", 1, 8)
      assert.isFalse(yield* upsert(alpha, removed))
      rows.unshift(removed)
      assert.deepStrictEqual(yield* lookup(viewer), { items: [], count: 0 })
      assert.strictEqual((yield* search([alpha, beta], viewer, "receipt")).items[0]?.link, "/beta/files/same")
      assert.isTrue(yield* upsert(alpha, { ...removed, revision: 3, deleted: true }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 2 }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 3 }))
    }).pipe(Effect.provide([runtime, local]))
  }))
})
