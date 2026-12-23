import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { FormatProvider } from "../../src/format-provider.tsx"
import type { FormatSettings } from "../../src/format.ts"
import { TimePicker } from "../../src/time-picker.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const open = async (value: number | null, settings: FormatSettings = { hourCycle: "h23" }) => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <FormatProvider settings={settings}>
        <TimePicker aria-label="Time" value={value} onValueChange={() => {}} />
      </FormatProvider>
    )
  )
  // By role: the closed listbox is named by the trigger too, so a label locator can match both.
  await userEvent.click(page.getByRole("combobox", { name: "Time" }))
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

  it("names times on the clock the app's format provider sets", async () => {
    const options = await open(null, { locale: "en-US", hourCycle: "h12" })
    assert.isTrue(options.some((option) => option.textContent === "9:30 PM"))
  })

  it("waits for the hour before committing a minute in split mode", async () => {
    const committed: Array<number> = []
    await act(async () =>
      mount(document.createElement("div")).render(
        <TimePicker aria-label="Time" step={1} value={null} onValueChange={(next) => committed.push(next)} />
      )
    )

    await userEvent.click(page.getByRole("combobox", { name: "Time minute" }))
    await userEvent.click(
      page.getByRole("listbox", { name: "Time minute" }).getByRole("option", { name: "30", exact: true })
    )
    const early = [...committed]
    await userEvent.click(page.getByRole("combobox", { name: "Time hour" }))
    await userEvent.click(
      page.getByRole("listbox", { name: "Time hour" }).getByRole("option", { name: "09", exact: true })
    )

    assert.deepStrictEqual([early, committed], [[], [9 * 60 + 30]])
  })
})
