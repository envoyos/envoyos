import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { useMediaQuery } from "../../src/lib/media-query.ts"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

function Width() {
  return <output>{useMediaQuery("(max-width: 600px)") ? "narrow" : "wide"}</output>
}

describe("useMediaQuery", () => {
  it("re-renders when the query starts matching", async () => {
    await page.viewport(1024, 768)
    const host = document.createElement("div")
    await act(async () => mount(host).render(<Width />))
    const before = host.textContent

    await page.viewport(500, 768)
    await act(async () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))

    assert.deepStrictEqual([before, host.textContent], ["wide", "narrow"])
  })
})
