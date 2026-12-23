/**
 * Tests that the preview server encodes every answer for every link of every scenario.
 */
// oxlint-disable-next-line import/no-unassigned-import -- the share atoms read `location` when they load
import "./browser.ts"

import { assert, it } from "@effect/vitest"
import * as Testing from "@envoyos/preview/Testing"
import { Effect, Result } from "effect"

import { startUpload } from "../../src/preview/actions/share.ts"
import { castOf, type Scenario, scenarios } from "../../src/preview/cast.ts"
import { ShareApi } from "../../src/preview/server/api.ts"
import { checkOf, fixturesFor } from "../../src/preview/server/fixtures.ts"
import { makeWorld, type World } from "../../src/preview/world/share.ts"
import { now } from "./harness.ts"

const sha256 = "a".repeat(64)

// A drop's world also serves an upload in flight.
const worldOf = (scenario: Scenario): World => {
  const world = makeWorld(castOf(scenario), now)
  const drop = world.links.find((link) => link.kind === "drop")
  if (!drop) return world

  return Result.getOrThrow(startUpload.apply(world, drop.id, "key", "draft.txt", "text/plain", 13, sha256)).world
}

it.effect("encodes every answer for every link of every scenario", () =>
  Effect.forEach(Object.keys(scenarios) as ReadonlyArray<Scenario>, (scenario) => {
    const world = worldOf(scenario)

    return Effect.forEach(
      world.links.flatMap((link) => fixturesFor(world, link.id)),
      (fixtures) => Testing.checkFixtures(ShareApi, fixtures, world)
    )
  }))

it("sends the current file only for a live file share, as Core does", () => {
  const world = makeWorld(castOf("file"), now)
  const linkOf = (id: string) => world.links.find((link) => link.id === id)!

  assert.isDefined(checkOf(world, linkOf("notes")).file)
  assert.isUndefined(checkOf(world, linkOf("budget")).file)
})
