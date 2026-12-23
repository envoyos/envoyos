/**
 * Reference resolution: Core asks each provider in a signed batch, shows a title only where the provider grants access
 * and the caller holds a granted link, and never trusts a reply it cannot verify.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { forCaller, revoke } from "@envoyos/applications/Links"
import { active } from "@envoyos/applications/Registry"
import { ReadCache } from "@envoyos/cache/ReadCache"
import type { Actor } from "@envoyos/identity/Contract"
import { resolver } from "@envoyos/runtime/References"
import { GuestId } from "@envoyos/sdk/Identifiers"
import type { Answer } from "@envoyos/sdk/References"
import { documents } from "@envoyos/search/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, Layer, type Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { installedReferences } from "../../src/modules/identity/References.ts"
import { deployment, signer } from "../fixtures/Deployment.ts"
import { noVault } from "../fixtures/Installation.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, Layer.merge(runtime, noVault)))

const database = { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }

const app = (id: string, uses?: ReadonlyArray<unknown>) =>
  signer()({
    format: 1,
    id,
    profile: "data",
    name: id === "notes" ? "Notes" : "Planner",
    description: id,
    version: "1.0.0",
    surfaces: ["web", "api"],
    resources: [{ name: id === "notes" ? "note" : "plan", label: "Record", resolve: 1 }],
    ...(uses ? { uses } : {}),
    capabilities: { required: ["records.read", ...uses ? ["references.resolve"] : []], optional: [] },
    database,
    access: { actions: ["records.read"], tester: false }
  }, ["records.read", ...uses ? ["references.resolve"] : []])

const planner = app("planner", [{ app: "notes", purpose: "Show linked notes", required: true, references: true }])

const note = { app: "notes", kind: "note", id: "n1" }
const plan = { app: "planner", kind: "plan", id: "p1" }

// Notes and Planner are installed, Planner holds a granted `references` link to Notes, and each app answers
// `/envoyos/resolve` through the runtime route with whatever `answers` says.
const linked = Effect.gen(function*() {
  const context = yield* deployment
  const notes = yield* context.install(app("notes"))
  const caller = yield* context.install(planner)
  const ids = { notes: notes.id, planner: caller.id }

  let answers: (references: ReadonlyArray<{ readonly id: string }>) => ReadonlyArray<Answer | undefined> = (
    references
  ) => references.map((reference) => ({ access: "read", title: "Title " + reference.id, path: "/r/" + reference.id }))
  let tamper = false
  const calls: Array<string> = []

  const handlers = new Map(
    yield* Effect.forEach(
      [[notes, "notes"], [caller, "planner"]] as const,
      ([installed, slug]) =>
        Effect.gen(function*() {
          const origin = "https://" + slug + ".os.localhost"
          const route = resolver((_viewer, references) => Effect.sync(() => answers(references))).pipe(
            Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
              ENVOYOS_ORIGIN: origin,
              ENVOYOS_INSTALLATION: installed.id,
              ENVOYOS_CREDENTIAL: installed.credential
            })))
          )
          const api = HttpRouter.toWebHandler(route, { disableLogger: true })
          yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

          return [origin, api.handler] as const
        })
    )
  )
  const send: typeof fetch = (url, init) => {
    const outgoing = new Request(url, init)
    const target = new URL(outgoing.url)
    calls.push(target.host)
    outgoing.headers.set("host", target.host)

    const response = handlers.get(target.origin)!(outgoing)
    if (!tamper) return response

    return response.then((answered) => {
      const headers = new Headers(answered.headers)
      headers.set("x-envoyos-proof", "x".repeat(43))
      return new Response(answered.body, { status: answered.status, headers })
    })
  }

  // One cache for the whole case, as the server holds one, so a second call can hit what the first stored.
  const cache = yield* Layer.build(ReadCache.layer.pipe(Layer.provide(NodeServices.layer)))
  const resolveAs = Effect.fnUntraced(
    function*(actor: Actor, references: ReadonlyArray<unknown>, from: string = ids.planner) {
      const step = yield* context.db.transaction((tx) =>
        inRequest(tx, actor)(
          Effect.flatMap(active(from), (row) => installedReferences(row, { references } as Schema.Json))
        )
      )

      return (yield* step).items
    },
    // The provider route reads the live clock and refuses a query dated at the test clock's zero.
    TestClock.withLive,
    Effect.provide(cache),
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.Fetch, send)
  )

  return {
    ...context,
    ids,
    calls,
    resolveAs,
    resolve: (references: ReadonlyArray<unknown>, from?: string) => resolveAs(context.actor, references, from),
    answer: (next: typeof answers) => {
      answers = next
    },
    tamper: (on: boolean) => {
      tamper = on
    }
  }
})

layer(Postgres.layer, { timeout: "90 seconds" })("References", (it) => {
  it.effect("shows the title and link a provider grants, and no title where it grants no access", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, answer } = yield* linked

      const [shown, own] = yield* resolve([note, plan])
      assert.deepStrictEqual(shown, {
        reference: note,
        state: "ok",
        app: { name: "Notes" },
        access: "read",
        title: "Title n1",
        url: "https://notes.os.localhost/r/n1"
      })
      assert.strictEqual(own?.title, "Title p1")

      answer((references) => references.map(() => ({ access: "none", title: "Secret plans", path: "/r/x" })))
      const [hidden] = yield* resolve([{ ...note, id: "n2" }])
      assert.deepStrictEqual(hidden, {
        reference: { ...note, id: "n2" },
        state: "denied",
        app: { name: "Notes" },
        access: "none"
      })
    })))

  it.effect("denies another app's references once the owner revokes the link, without reading the cache", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, transaction, ids, calls } = yield* linked

      assert.strictEqual((yield* resolve([note]))[0]?.title, "Title n1")
      assert.strictEqual((yield* resolve([note]))[0]?.title, "Title n1")
      assert.lengthOf(calls, 1)

      const [link] = yield* transaction(forCaller(ids.planner))
      yield* transaction(revoke(ids.planner, link!.id, link!.revision))

      const [denied] = yield* resolve([note])
      assert.strictEqual(denied?.state, "denied")
      assert.isUndefined(denied?.title)
    })))

  it.effect("resolves only the caller's own references for an app without a grant", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, ids } = yield* linked

      const [own, foreign] = yield* resolve([note, plan], ids.notes)

      assert.strictEqual(own?.state, "ok")
      assert.strictEqual(foreign?.state, "denied")
      assert.isUndefined(foreign?.title)
    })))

  it.effect("refuses a reply whose path leaves the provider's origin", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, answer } = yield* linked

      answer((references) => references.map(() => ({ access: "read", title: "Phish", path: "//evil.example" })))
      const [refused] = yield* resolve([note])

      assert.strictEqual(refused?.state, "unavailable")
      assert.isUndefined(refused?.url)
      assert.isUndefined(refused?.title)
    })))

  it.effect("refuses a reply that is not signed with the provider's key", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, tamper } = yield* linked

      tamper(true)
      const [refused] = yield* resolve([note])

      assert.strictEqual(refused?.state, "unavailable")
      assert.isUndefined(refused?.title)
    })))

  it.effect("gives the owner the search index title, marked stale, when a provider fails", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve, tamper, db, ids, actor } = yield* linked
      yield* db.insert(documents).values({
        app: ids.notes,
        kind: "note",
        id: "n1",
        owner: actor.id,
        revision: 1,
        title: "Indexed title",
        body: "",
        localPath: "/r/n1",
        digest: "d",
        deleted: false,
        indexedAt: 1
      })

      tamper(true)
      const [stale] = yield* resolve([note])

      assert.strictEqual(stale?.title, "Indexed title")
      assert.isTrue(stale?.stale)
    })))

  it.effect("gives a guest who cannot sign in to the provider nothing, whatever the provider says", () =>
    inRuntime(Effect.gen(function*() {
      const { resolveAs, calls } = yield* linked
      const guest: Actor = { kind: "guest", id: GuestId.make(randomUUID()), fresh: true }

      const [denied] = yield* resolveAs(guest, [plan])

      assert.strictEqual(denied?.state, "denied")
      assert.isUndefined(denied?.title)
      assert.deepStrictEqual(calls, [])
    })))

  it.effect("refuses more than 50 references", () =>
    inRuntime(Effect.gen(function*() {
      const { resolve } = yield* linked

      yield* resolve(Array.from({ length: 51 }, (_, i) => ({ ...note, id: "n" + i }))).pipe(
        expectFailure({ _tag: "Invalid" })
      )
    })))
})
