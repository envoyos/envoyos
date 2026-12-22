import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { userEvent } from "vitest/browser"

import { ToggleGroup, ToggleGroupItem } from "../../src/toggle-group.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

// The page's focus colour, resolved to the rgb() form computed styles use.
const focusColour = () => {
  const probe = document.createElement("span")
  probe.style.color = "var(--color-focus)"
  document.body.append(probe)
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}

describe("ToggleGroup", () => {
  it("shows the focus ring on a pressed joined toggle", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <ToggleGroup variant="outline" defaultValue={["left"]} aria-label="Alignment">
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
        </ToggleGroup>
      )
    )
    await userEvent.keyboard("{Tab}")
    const pressed = document.activeElement as HTMLElement
    assert.strictEqual(pressed.getAttribute("aria-pressed"), "true")
    const colour = focusColour()
    // Waits out the shadow transition.
    await vi.waitFor(() => assert.include(getComputedStyle(pressed).boxShadow, colour))
  })
})
