import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { vi } from "vitest"
import { page } from "vitest/browser"

import { CopyButton } from "../../src/copy-button.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(async () => {
  await unmountAll()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const press = async (writeText: () => Promise<void>) => {
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(writeText)
  await act(async () => mount(document.createElement("div")).render(<CopyButton value="run_42" label="Copy ID" />))
  const button = page.getByRole("button").element()

  await act(async () => (button as HTMLButtonElement).click())
  return button
}

describe("CopyButton", () => {
  it("returns to its label after copying", async () => {
    vi.useFakeTimers()
    const button = await press(() => Promise.resolve())
    const copied = button.textContent

    await act(async () => vi.advanceTimersByTime(1500))

    assert.deepStrictEqual([copied, button.textContent], ["Copied", "Copy ID"])
  })

  it("says it couldn't copy when the clipboard refuses", async () => {
    await press(() => Promise.reject(new Error("denied")))

    assert.strictEqual(page.getByRole("status").element().textContent, "Couldn’t copy")
  })
})
