import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { ColorPicker } from "../../src/color-picker.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const open = async (value: string) => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <ColorPicker aria-label="Accent" value={value} onValueChange={() => {}} />
    )
  )
  await userEvent.click(page.getByRole("button", { name: "Accent" }))
}

describe("ColorPicker", () => {
  it("marks #FFF as the selected #ffffff swatch", async () => {
    await open("#FFF")
    assert.strictEqual(page.getByLabelText("White").element().getAttribute("aria-selected"), "true")
    assert.strictEqual(page.getByLabelText("Black").element().getAttribute("aria-selected"), "false")
  })

  it("reads an oklch value into its channels", async () => {
    await open("oklch(1 0 0)")
    assert.strictEqual(page.getByLabelText("Red value").element().getAttribute("value"), "255")
  })
})
