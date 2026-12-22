import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { TimePicker } from "../../src/time-picker.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const open = async (value: number | null) => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <TimePicker aria-label="Time" value={value} onValueChange={() => {}} />
    )
  )
  await userEvent.click(document.querySelector<HTMLElement>("[aria-label=Time]")!)
  return Array.from(document.querySelectorAll<HTMLElement>("[role=option]"))
}

describe("TimePicker", () => {
  it("lists times on a 24-hour clock by default", async () => {
    const options = await open(null)
    assert.strictEqual(options[0]?.textContent, "00:00")
    assert.isTrue(options.some((option) => option.textContent === "21:30"))
  })

  it("selects an off-grid value", async () => {
    const options = await open(9 * 60 + 7)
    const chosen = options.find((option) => option.textContent === "09:07")
    assert.strictEqual(chosen?.getAttribute("aria-selected"), "true")
  })
})
