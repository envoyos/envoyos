/**
 * Tests that preview answers a one-step install as the host does: at once, only for the release shown, and with a
 * review when another app is waiting for the new one.
 */
import { assert, it } from "@effect/vitest"
import { Result } from "effect"

import { hostRequest } from "../../src/preview/actions/host.ts"
import { castOf } from "../../src/preview/cast.ts"
import { makeWorld, type World } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)

const install = (world: World, slug: string, digest?: string) => {
  const offer = world.platform.host?.catalog.find((app) => app.slug === slug)?.install
  if (!offer) throw new Error("Preview does not offer " + slug + " in one step")

  const outcome = hostRequest(world, "receipt", {
    action: "install",
    slug,
    digest: digest ?? offer.digest,
    label: ""
  })
  if (Result.isFailure(outcome)) throw new Error("The host refused the request")
  const { installed, host } = outcome.success.world.platform

  return {
    installed: installed.some((app) => app.slug === slug),
    receipt: host?.history[0]?.phase,
    review: host?.review?.slug
  }
}

it("installs an app that needs no answer at once, and only the release the owner saw", () => {
  const world = makeWorld(castOf("fresh"), now)

  assert.deepStrictEqual(install(world, "drive"), { installed: true, receipt: "complete", review: undefined })
  assert.deepStrictEqual(install(world, "drive", "0".repeat(64)), {
    installed: false,
    receipt: "failed",
    review: undefined
  })
})

it("asks for a review when an installed app is waiting for the new one", () => {
  const world = makeWorld(castOf("household"), now)

  assert.deepStrictEqual(install(world, "recipes"), { installed: false, receipt: "complete", review: "recipes" })
})
