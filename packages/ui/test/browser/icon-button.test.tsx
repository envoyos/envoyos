import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { HapticsProvider } from "../../src/haptics.tsx"
import { IconButton } from "../../src/icon-button.tsx"
import { SearchIcon } from "../../src/icons.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async () => {
  await act(async () =>
    mount(document.createElement("div")).render(
      <HapticsProvider>
        <IconButton aria-label="Search">
          <SearchIcon size={15} />
        </IconButton>
      </HapticsProvider>
    )
  )
  return document.querySelector<HTMLButtonElement>("button[aria-label=Search]")!
}

describe("IconButton", () => {
  it("shows the kit focus ring", async () => {
    const button = await render()
    await userEvent.keyboard("{Tab}")
    assert.strictEqual(document.activeElement, button)
    assert.strictEqual(getComputedStyle(button).outlineStyle, "solid")
    assert.strictEqual(getComputedStyle(button).outlineWidth, "2px")
  })

  it("taps a haptic on press, like every button", async () => {
    const button = await render()
    const vibrate = vi.spyOn(navigator, "vibrate")
    try {
      await userEvent.click(button)
      assert.strictEqual(vibrate.mock.calls.length, 1)
    } finally {
      vibrate.mockRestore()
    }
  })

  it("is a control-md square that keeps its icon's size", async () => {
    const button = await render()
    assert.strictEqual(button.getBoundingClientRect().height, 32)
    assert.strictEqual(button.querySelector("svg")?.getBoundingClientRect().width, 15)
  })
})
