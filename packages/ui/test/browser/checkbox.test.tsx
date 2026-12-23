import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { Checkbox } from "../../src/checkbox.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const tick = () => {
  const style = getComputedStyle(document.querySelector("[role=checkbox] path")!)
  return { offset: style.strokeDashoffset, transitions: style.transitionProperty }
}

describe("Checkbox", () => {
  it("draws the tick in with a stroke transition when checked", async () => {
    await act(async () => mount(document.createElement("div")).render(<Checkbox aria-label="Done" />))
    const unchecked = tick()

    await userEvent.click(page.getByRole("checkbox", { name: "Done" }).element())
    // The stroke transitions in, so wait for it to settle.
    await vi.waitFor(() => assert.strictEqual(tick().offset, "0px"))

    assert.strictEqual(unchecked.offset, "1px")
    assert.include(unchecked.transitions, "stroke-dashoffset")
  })
})
