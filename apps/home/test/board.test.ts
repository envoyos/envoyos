/**
 * Tests how the widget board places and sizes widgets.
 */
import { assert, it } from "@effect/vitest"
import { Option } from "effect"

import { arrange, createTile, decodeBoard, intersects } from "../src/features/widgets/model/board.ts"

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

it("stacks automatic widgets down the right edge until the screen is full", () => {
  const cards = ["calendar", "summary", "clock"].map((id) => [createTile(id, "2x2", id)])

  const placed = arrange(cards, 6, false, 4)

  assert.deepStrictEqual(placed.get("calendar"), { x: 4, y: 0, w: 2, h: 2 })
  assert.deepStrictEqual(placed.get("summary"), { x: 4, y: 2, w: 2, h: 2 })
  assert.deepStrictEqual(placed.get("clock"), { x: 2, y: 0, w: 2, h: 2 })
})

it("reads a board saved before its format field as format 1 and refuses an unknown format", () => {
  const tiles = [createTile("native/clock", "2x2", "clock")]
  const saved = decodeBoard(JSON.stringify({ locked: false, favorites: [], tiles }))

  assert.deepStrictEqual(Option.getOrUndefined(saved), { format: 1, locked: false, favorites: [], tiles })
  assert.isTrue(Option.isNone(decodeBoard(JSON.stringify({ format: 2, locked: false, favorites: [], tiles }))))
})
