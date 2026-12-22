/**
 * Tests that saved wallpaper and widget settings must fit their declared controls.
 */
import { assert, it } from "@effect/vitest"
import { controls, type Manifest } from "@envoyos/protocol/Wallpaper"

const settings: Manifest["settings"] = {
  speed: { type: "slider", label: "Speed", min: 0, max: 2, default: 1 },
  mode: { type: "select", label: "Mode", default: "Calm", options: ["Calm", "Busy"] },
  glow: { type: "toggle", label: "Glow", default: false }
}

it("rejects saved values outside their control for wallpapers and widgets alike", () => {
  // Wallpapers save JSON values. Widgets save every value as text.
  assert.deepStrictEqual(controls(settings, { speed: 3, mode: "Loud", glow: "yes" }), {
    speed: 1,
    mode: "Calm",
    glow: false
  })
  assert.deepStrictEqual(controls(settings, { speed: "3", mode: "Loud", glow: "yes" }), {
    speed: 1,
    mode: "Calm",
    glow: false
  })
})

it("keeps saved values that fit their control", () => {
  assert.deepStrictEqual(controls(settings, { speed: 2, mode: "Busy", glow: true, extra: "x" }), {
    speed: 2,
    mode: "Busy",
    glow: true
  })
  assert.deepStrictEqual(controls(settings, { speed: "0.5", mode: "Busy", glow: "true" }), {
    speed: 0.5,
    mode: "Busy",
    glow: true
  })
})
