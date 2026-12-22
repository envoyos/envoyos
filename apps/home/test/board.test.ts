/**
 * Tests how the widget board places and sizes widgets.
 */
import { assert, it } from "@effect/vitest"

import { arrange, createTile, intersects } from "../src/features/widgets/model/board.ts"

it("moves a widget that overlaps a placed one to free cells", () => {
  const first = { ...createTile("clock", "2x2", "first"), x: 0, y: 0, moved: 2 }
  const second = { ...createTile("notes", "2x2", "second"), x: 1, y: 1, moved: 1 }

  const placed = arrange([[first], [second]], 4, false)

  assert.deepStrictEqual(placed.get("first"), { x: 0, y: 0, w: 2, h: 2 })
  assert.strictEqual(intersects(placed.get("first")!, placed.get("second")!), false)
})

it("keeps a widget no wider than the board", () => {
  const wide = { ...createTile("feed", "4x2", "wide"), x: 0, y: 0 }

  assert.deepStrictEqual(arrange([[wide]], 2, true).get("wide"), { x: 0, y: 0, w: 2, h: 2 })
})
