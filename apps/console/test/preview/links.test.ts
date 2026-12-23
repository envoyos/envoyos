/** Preview links show what the server can know about each provider. */
import { assert, it } from "@effect/vitest"

import { castOf } from "../../src/preview/cast.ts"
import { shownLink } from "../../src/preview/world/links.ts"
import { makeWorld } from "../../src/preview/world/World.ts"

const world = makeWorld(castOf("household"), Date.UTC(2026, 11, 22, 9))

it("a link to a provider that is not installed has no operation details and names the provider by its id", () => {
  const { installed, links } = world.platform
  const absent = links.find((link) => !installed.some((app) => app.slug === link.provider.slug))!
  const shown = shownLink(absent, world.platform)

  assert.deepStrictEqual([shown.title, shown.risk, shown.approval], [undefined, undefined, undefined])
  assert.strictEqual(shown.provider.name, absent.provider.slug)
})
