/**
 * Tests that every preview link and panel section renders in every scenario.
 */
// oxlint-disable-next-line import/no-unassigned-import -- the share atoms read `location` when they load
import "./browser.ts"

import { RegistryProvider } from "@effect/atom-react"
import { assert, it } from "@effect/vitest"
import type * as Pages from "@envoyos/preview/Pages"
import * as PanelAtoms from "@envoyos/preview/PanelAtoms"
import * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"
import { Effect } from "effect"
import { createElement, Fragment } from "react"
import { renderToString } from "react-dom/server"

import { type Scenario, scenarios } from "../../src/preview/cast.ts"
import { connectPanel, preview } from "../../src/preview/install.ts"
import { pages } from "../../src/preview/panel/pages.ts"
import { sections } from "../../src/preview/panel/sections.tsx"
import type { World } from "../../src/preview/world/share.ts"
import { now, open, page, render, stateOf, tab } from "./harness.ts"

const scenarioIds = Object.keys(scenarios) as ReadonlyArray<Scenario>

// What opening each link shows: a refused link asks again, an open one shows its item.
const expected = (world: World, fragment: string) => {
  const link = world.links.find((candidate) => candidate.fragment === fragment)
  if (!link) return "NoKey"

  return link.status === "active" ? "Ready" : "WrongPassphrase"
}

const visit = Effect.fnUntraced(function*(target: Pages.Page) {
  const fragment = target.path.slice(2)
  const world = yield* Store.read<World>()
  const registry = yield* page
  const link = world.links.find((candidate) => candidate.fragment === fragment)
  const state = link ? yield* open(registry, link.id) : stateOf(registry, fragment)

  if (state._tag !== expected(world, fragment)) {
    return yield* Effect.fail(new Error(target.label + " showed " + state._tag))
  }

  assert.isNotEmpty(render(registry, state))
}, Effect.scoped)

it.live("opens every link of every scenario", () =>
  Testing.checkRoutes({ scenarios: scenarioIds, layer: (scenario) => preview(scenario, { now }), pages, visit }))

it.live("renders every panel section in every scenario", () =>
  Effect.forEach(scenarioIds, (scenario) =>
    Effect.gen(function*() {
      const panel = yield* connectPanel
      const html = renderToString(
        createElement(
          RegistryProvider,
          { initialValues: [[PanelAtoms.previewAtom, panel]] },
          ...sections.map(({ Component, id }) => createElement(Fragment, { key: id }, createElement(Component)))
        )
      )

      assert.include(html, "Expire the link")
    }).pipe(Effect.provide(tab(scenario)))))
