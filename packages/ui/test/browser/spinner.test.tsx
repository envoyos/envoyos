import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { cdp } from "vitest/browser"

import { Spinner } from "../../src/spinner.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(async () => {
  unmountAll()
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
})

describe("Spinner", () => {
  it("keeps a slow spin under reduced motion", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }]
    })
    const host = document.createElement("div")
    await act(async () => mount(host).render(<Spinner />))
    const style = getComputedStyle(host.querySelector("svg")!)

    assert.deepStrictEqual([style.animationDuration, style.animationIterationCount], ["2.4s", "infinite"])
  })
})
