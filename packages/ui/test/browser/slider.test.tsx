import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Slider } from "../../src/slider.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const percent = (value: number) => Math.round(value * 100) + "%"

describe("Slider", () => {
  it("announces the formatted value", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <Slider defaultValue={0.42} min={0} max={1} step={0.01} formatValue={percent} />
      )
    )
    assert.strictEqual(document.querySelector("input[type=range]")?.getAttribute("aria-valuetext"), "42%")
  })
})
