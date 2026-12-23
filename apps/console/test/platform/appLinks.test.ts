/**
 * Tests the link status the preview shows, which follows Core's `Links.views`.
 */
import { assert, it } from "@effect/vitest"

import { castOf } from "../../src/preview/cast.ts"
import { shownLink } from "../../src/preview/world/links.ts"
import { platform } from "../../src/preview/world/platform.ts"

const now = Date.UTC(2026, 11, 22, 9)

it("shows a granted link as blocked once the apps switch is off for either app", () => {
  const world = platform(castOf("household"), now)
  const link = world.links.find((row) => row.caller.slug === "journal" && row.name === "find_person")
  if (!link) return assert.fail("Journal has no link to Tide")

  const tide = world.installed.find((app) => app.slug === "tide")
  const off = (app: string | undefined) => ({
    ...world,
    workloads: world.workloads.map((workload) => workload.app === app ? { ...workload, blocked: ["apps"] } : workload)
  })

  assert.strictEqual(shownLink(link, world).status, "granted")
  assert.strictEqual(shownLink(link, off(link.caller.id)).status, "blocked")
  assert.strictEqual(shownLink(link, off(tide?.id)).status, "blocked")
})
