import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { RadialGauge } from "../../src/radial-gauge.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("RadialGauge", () => {
  it("speaks its value with the caption once", async () => {
    const host = document.createElement("div")
    await act(async () =>
      mount(host).render(<RadialGauge label="Requests" value={450} max={1000} caption="of 1,000 requests" />)
    )

    const meter = page.getByRole("meter", { name: "Requests" }).element()

    assert.strictEqual(meter.getAttribute("aria-valuetext"), "450 of 1,000 requests")
    assert.isNotNull(host.querySelector("[aria-hidden=true] .tabular"))
  })
})
