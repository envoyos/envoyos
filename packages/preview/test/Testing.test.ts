/**
 * The preview test helpers check fixtures, pages and actions across every scenario.
 */
import { assert, it } from "@effect/vitest"
import { previewOrigin } from "@envoyos/client/Connection"
import { Effect } from "effect"

import type * as Pages from "../src/Pages.tsx"
import * as Store from "../src/Store.ts"
import * as Testing from "../src/Testing.ts"
import { Transport } from "../src/Transport.ts"
import { actions, archiveNote, createNote } from "./example/actions.ts"
import { ExampleApi, type notes } from "./example/api.ts"
import { castOf, type Scenario } from "./example/cast.ts"
import { fixtures } from "./example/fixtures.ts"
import { preview } from "./example/install.ts"
import { pages } from "./example/pages.ts"
import { makeWorld, type World } from "./example/world.ts"

const now = Date.UTC(2026, 11, 22, 9)
const scenarios: ReadonlyArray<Scenario> = ["empty", "typical"]

// The example has no React routes, so a visit fetches what each page loads, the way its screen would.
const visit = Effect.fnUntraced(function*(page: Pages.Page) {
  const { fetch } = yield* Transport
  yield* Effect.promise(() => fetch(previewOrigin + page.path))
})

it.effect("passes every fixture of every scenario", () =>
  Effect.forEach(
    scenarios,
    (scenario) => Testing.checkFixtures(ExampleApi, fixtures, makeWorld(castOf(scenario), now))
  ))

it.effect("names a fixture its success schema refuses", () =>
  Effect.gen(function*() {
    const broken: Testing.Fixtures<typeof notes, World> = {
      notes: { list: (world) => world.notes.map((note) => ({ ...note, title: "" })) }
    }

    const error = yield* Effect.flip(Testing.checkFixtures(ExampleApi, broken, makeWorld(castOf("typical"), now)))

    assert.strictEqual(error.check, "fixtures")
    assert.strictEqual(error.failures.length, 1)
    assert.match(error.failures[0]!, /^notes\.list: /)
  }))

it.effect("opens every page of every scenario", () =>
  Testing.checkRoutes({ scenarios, layer: (scenario) => preview(scenario, { now }), pages, visit }))

it.effect("reports a page that reaches an unsimulated endpoint", () =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(Testing.checkRoutes({
      scenarios: ["typical"],
      layer: (scenario) => preview(scenario, { now }),
      pages: () => [{ title: "Notes", pages: [{ label: "Export", path: "/notes/export" }] }],
      visit
    }))

    assert.deepStrictEqual(error.failures, [
      "typical /notes/export: GET /notes/export died, unsimulated notes.export"
    ])
  }))

it.effect("opens a page without a session as the scenario starts, after a page that changed it", () =>
  Effect.gen(function*() {
    const sessions: Array<string> = []

    yield* Testing.checkRoutes({
      scenarios: ["typical"],
      layer: (scenario) => preview(scenario, { now }),
      pages: () => [{
        title: "Notes",
        pages: [
          { label: "As a guest", path: "/notes", session: "guest" },
          { label: "Notes", path: "/notes" }
        ]
      }],
      visit: () => Effect.map(Store.settings, (settings) => sessions.push(settings.session))
    })

    assert.deepStrictEqual(sessions, ["guest", "owner"])
  }))

const store = Store.layer({
  app: "example",
  scenario: "typical",
  world: (at) => makeWorld(castOf("typical"), at),
  actions,
  session: "owner",
  now
})

it.effect("replays every action to the same world", () =>
  Testing.checkReplay({
    layer: store,
    actions,
    entries: [createNote("note-3", "Birthday"), archiveNote("note-1"), archiveNote("note-3")]
  }))

it.effect("reports an action no entry exercises and an entry that is refused", () =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(Testing.checkReplay({ layer: store, actions, entries: [archiveNote("note-404")] }))

    assert.strictEqual(error.failures.length, 2)
    assert.strictEqual(error.failures[0], "notes.create: no entry exercises it")
    assert.match(error.failures[1]!, /^entry 0 notes\.archive: refused, /)
  }))
