/**
 * Tests the link status the preview shows, which follows Core's `Links.views`.
 */
import { assert, it } from "@effect/vitest"

import { stoppedLinks } from "../../src/features/platform/model/links.ts"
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

it("names the allowed links a permission change stops", () => {
  const world = platform(castOf("household"), now)
  const journal = world.installed.find((app) => app.slug === "journal")
  const uses = world.links.filter((link) => link.caller.id === journal?.id)
  const grants = journal?.grants.filter((grant) => grant !== "apps.call") ?? []

  assert.deepStrictEqual(
    stoppedLinks(uses, grants).map((link) => link.name),
    uses.filter((link) => link.kind === "operation" && link.status === "granted").map((link) => link.name)
  )
  assert.isAbove(stoppedLinks(uses, grants).length, 0)
  assert.deepStrictEqual(stoppedLinks(uses, journal?.grants ?? []), [])
})
