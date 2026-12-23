import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { CopyButton } from "../../src/copy-button.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(async () => {
  await unmountAll()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const press = async (onCopyError?: (error: unknown) => void) => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <CopyButton value="run_42" label="Copy ID" {...(onCopyError ? { onCopyError } : {})} />
    )
  )
  const button = page.getByRole("button").element()

  await act(async () => (button as HTMLButtonElement).click())
  return button
}

describe("CopyButton", () => {
  it("returns to its label after copying", async () => {
    // oxlint-disable-next-line landmines/no-test-doubles -- headless Chromium refuses clipboard writes without a grant.
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    vi.useFakeTimers()
    const button = await press()
    const copied = button.textContent

    await act(async () => vi.advanceTimersByTime(1500))

    assert.deepStrictEqual([copied, button.textContent], ["Copied", "Copy ID"])
  })

  it("says it couldn't copy when the clipboard refuses", async () => {
    // Whether Chromium refuses a real write depends on document focus, which other tests in the lane change.
    // oxlint-disable-next-line landmines/no-test-doubles -- the refusal must not depend on focus.
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("Write refused", "NotAllowedError"))
    const button = await press()

    // The page-wide announcer keeps an earlier test's message, so read the button's own status.
    assert.strictEqual(button.parentElement?.querySelector("[role=status]")?.textContent, "Couldn’t copy")
  })

  it("hands the refusal to the page", async () => {
    const refusal = new DOMException("Write refused", "NotAllowedError")
    // oxlint-disable-next-line landmines/no-test-doubles -- the refusal must not depend on focus.
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(refusal)
    const errors: Array<unknown> = []
    await press((error) => errors.push(error))

    assert.deepStrictEqual(errors, [refusal])
  })

  it("restarts its reset on a repeat copy", async () => {
    // oxlint-disable-next-line landmines/no-test-doubles -- headless Chromium refuses clipboard writes without a grant.
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    vi.useFakeTimers()
    const button = await press()
    await act(async () => vi.advanceTimersByTime(1000))

    await act(async () => (button as HTMLButtonElement).click())
    await act(async () => vi.advanceTimersByTime(1000))

    assert.strictEqual(button.textContent, "Copied")
  })

  it("copies without the Clipboard API, as on an insecure origin", async () => {
    // oxlint-disable-next-line landmines/no-test-doubles -- the test page is a secure origin, so the API must be hidden.
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true })
    try {
      await act(async () => mount(document.createElement("div")).render(<CopyButton value="run_42" label="Copy ID" />))
      const button = page.getByRole("button")

      await userEvent.click(button)

      assert.strictEqual(button.element().textContent, "Copied")
    } finally {
      // Deleting the own property uncovers the prototype's real clipboard again.
      // oxlint-disable-next-line landmines/no-test-doubles -- restores the real API hidden above.
      Reflect.deleteProperty(navigator, "clipboard")
    }
  })
})
