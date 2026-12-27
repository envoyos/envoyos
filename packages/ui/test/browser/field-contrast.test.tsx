import { afterEach, assert, beforeEach, describe, it } from "@effect/vitest"
import { act } from "react"
import { cdp } from "vitest/browser"

import { Input } from "../../src/input.tsx"
import { OTPInput } from "../../src/otp-input.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeEach(() => cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-contrast", value: "more" }] }))
afterEach(async () => {
  unmountAll()
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
})

// Any CSS colour as sRGB channels, through a canvas, so lch() and color-mix() resolve the way the page paints them.
const channels = (color: string): [number, number, number, number] => {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 1
  const context = canvas.getContext("2d")!
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data
  return [red, green, blue, alpha / 255]
}

const luminance = ([red, green, blue]: ReadonlyArray<number>) => {
  const linear = (value: number) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red!) + 0.7152 * linear(green!) + 0.0722 * linear(blue!)
}

// The visible ring of a box shadow list: the first shadow with a spread and some opacity.
const ring = (element: Element) => {
  const shadows = getComputedStyle(element).boxShadow.split(/,(?![^(]*\))/)
  for (const shadow of shadows) {
    const color = /^\s*((?:[a-z-]+\([^)]*\))|#[0-9a-f]+|[a-z]+)/i.exec(shadow)?.[1] ?? ""
    const spread = shadow.replace(color, "").trim().split(/\s+/).map(Number.parseFloat)[3] ?? 0
    if (spread > 0 && channels(color)[3] > 0) return channels(color)
  }
  return undefined
}

// Composites a translucent edge over the surface, as the page paints it.
const over = ([red, green, blue, alpha]: ReadonlyArray<number>, base: ReadonlyArray<number>) =>
  [red!, green!, blue!].map((value, index) => value * alpha! + base[index]! * (1 - alpha!))

const contrast = (element: Element, surface: Element) => {
  const base = channels(getComputedStyle(surface).backgroundColor)
  const edge = ring(element)
  if (!edge) return 1
  const [lighter, darker] = [luminance(over(edge, base)), luminance(base)].sort((a, b) => b - a)
  return (lighter! + 0.05) / (darker! + 0.05)
}

const render = async (surface: string) => {
  const host = document.createElement("div")
  host.className = "dark"
  await act(async () =>
    mount(host).render(
      <div className={surface} data-surface={surface === "bg-panel" ? "card" : undefined} data-testid="surface">
        <Input aria-label="Name" />
        <OTPInput aria-label="Code" />
      </div>
    )
  )
  const page = host.querySelector("[data-testid=surface]")!
  return {
    surface: page,
    input: host.querySelector("input")!,
    slot: host.querySelector("[data-slot=otp-input-slot]")!
  }
}

describe("dark field boundaries with more contrast", () => {
  it("draws an input edge of at least 3:1 against the page", async () => {
    const { surface, input } = await render("bg-bg")

    assert.isAtLeast(contrast(input, surface), 3)
  })

  it("draws an input edge of at least 3:1 against a card", async () => {
    const { surface, input } = await render("bg-panel")

    assert.isAtLeast(contrast(input, surface), 3)
  })

  it("draws a code slot edge of at least 3:1 against the page", async () => {
    const { surface, slot } = await render("bg-bg")

    assert.isAtLeast(contrast(slot, surface), 3)
  })
})
