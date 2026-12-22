/**
 * Tests that Home windows stay inside the work area.
 */
import { assert, it } from "@effect/vitest"

import { dragBounds, frameBounds } from "../src/features/home/model/windowBounds.ts"

it("keeps a saved window inside a work area that shrank", () => {
  const saved = { left: 900, top: 500, width: 800, height: 600 }

  assert.deepStrictEqual(frameBounds({ width: 1024, height: 700 }, "settings", "free", saved), {
    left: 224,
    top: 100,
    width: 800,
    height: 600
  })
  assert.deepStrictEqual(frameBounds({ width: 1024, height: 700 }, "settings", "left", saved), {
    left: 0,
    top: 0,
    width: 508,
    height: 700
  })
})

it("stops a dragged or resized window at the work area and its minimum size", () => {
  const area = { width: 1000, height: 800 }
  const start = { left: 100, top: 100, width: 400, height: 300 }

  assert.deepStrictEqual(dragBounds(area, start, "move", 900, -500), { left: 600, top: 0, width: 400, height: 300 })
  assert.deepStrictEqual(dragBounds(area, start, "se", -300, 900), { left: 100, top: 100, width: 340, height: 700 })
})
