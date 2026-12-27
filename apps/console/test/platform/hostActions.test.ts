/**
 * Tests the descriptions of the runtime actions on a managed app, and that uninstalling a running one is one action.
 */
import { assert, it } from "@effect/vitest"

import { hostActionDescriptions, uninstallRequests } from "../../src/features/platform/model/hostActions.ts"
import { castOf } from "../../src/preview/cast.ts"
import { hostOf } from "../../src/preview/world/host.ts"

it("describes every confirmed app action in words, never the app address", () => {
  for (const app of [{}, { static: true as const }]) {
    for (const describe of Object.values(hostActionDescriptions)) {
      const text = describe(app)

      assert.isAbove(text.length, 0)
      assert.notInclude(text, "https://")
    }
  }
})

it("uninstalls a running app by turning it off, then removing it once the host reports it off", () => {
  const host = hostOf(castOf("household"), Date.UTC(2026, 11, 22, 9))
  const app = host.managed.find((item) => item.slug === "tide")
  if (!app) return assert.fail("The household has no Tide")

  const [first, next] = uninstallRequests(app)
  assert.strictEqual(first.action, "disable")
  // The receipt can arrive before the inventory, and the host refuses a stale revision.
  assert.isUndefined(next?.(host))
  assert.deepInclude(next?.({ ...host, managed: [{ ...app, status: "disabled", revision: 3 }] }), {
    action: "remove",
    revision: 3
  })
})
