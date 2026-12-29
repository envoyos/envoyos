// @vitest-environment happy-dom
/**
 * How the desktop's first frame gets the owner's apps.
 */
import { assert, it } from "@effect/vitest"
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { PrincipalId } from "@envoyos/sdk/Identifiers"
import { AsyncResult } from "effect/reactivity"

import { homeAtom } from "../src/atoms/home.ts"
import { homeRuntime } from "../src/lib/atomRegistry.ts"

const session: SystemBootstrap = {
  version: 1,
  actor: { id: PrincipalId.make("5f0c8a52-1b7e-4a52-9b0e-0d5f6f1f2a11"), kind: "owner", fresh: true },
  csrf: "proof",
  grants: ["home"],
  revision: "test",
  display: { revision: 0, values: {} },
  format: { hourCycle: "h23" },
  origin: "https://api.example.org",
  desktop: {
    apps: [{ id: "tide", name: "Tide", host: "tide.example.org", icon: "/tide.svg" }],
    inbox: [],
    runs: [],
    approvals: [],
    machines: []
  }
}

it("shows the bootstrap's apps without a request, and still refreshes them", () => {
  const { registry, revoke } = homeRuntime(session)
  const release = registry.mount(homeAtom)

  try {
    const first = registry.get(homeAtom)
    assert.isTrue(AsyncResult.isSuccess(first))
    assert.isFalse(first.waiting)
    assert.deepStrictEqual(AsyncResult.getOrThrow(first).apps.map(({ name }) => name), ["Tide"])

    registry.refresh(homeAtom)
    assert.isTrue(registry.get(homeAtom).waiting)
    assert.isTrue(AsyncResult.isSuccess(registry.get(homeAtom)))
  } finally {
    release()
    revoke()
  }
})
