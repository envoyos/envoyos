import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page, userEvent } from "vitest/browser"

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../src/dropdown-menu.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

// Paints any CSS colour onto a pixel, so lch(), color-mix() and hex all come back as sRGB channels.
const channels = (color: string): ReadonlyArray<number> => {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  return Array.from(context.getImageData(0, 0, 1, 1).data.subarray(0, 3))
}

// WCAG 2 relative luminance.
const luminance = (color: string) => {
  const [red = 0, green = 0, blue = 0] = channels(color).map((channel) => {
    const value = channel / 255
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

const contrast = (foreground: string, background: string) => {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

describe("DropdownMenuTrigger", () => {
  it("keeps the open accent trigger readable", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <DropdownMenu presentation="popover">
          <DropdownMenuTrigger variant="accent">Sort</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Newest first</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    )
    const trigger = page.getByRole("button", { name: "Sort" }).element() as HTMLElement

    // Opened from the keyboard, so no hover fill hides the open one.
    await act(async () => trigger.focus())
    await userEvent.keyboard("{Enter}")
    // Read the open colours, not a frame of the fade into them.
    for (const animation of trigger.getAnimations()) animation.finish()
    const style = getComputedStyle(trigger)

    assert.strictEqual(trigger.dataset.open, "")
    assert.isAtLeast(contrast(style.color, style.backgroundColor), 4.5)
  })
})
