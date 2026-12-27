/**
 * Widget instances belong to the owner. Only references to installed apps and device packages persist.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

/** @internal */
export const sizes = ["1x1", "2x1", "2x2", "4x2", "4x4"] as const
/** @internal */
export const finishes = ["Glass", "Transparent", "Solid", "Monochrome", "Tinted", "Original"] as const

const coordinate = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 512 }))
const tile = Schema.Struct({
  id: Schema.NonEmptyString,
  template: Schema.NonEmptyString,
  size: Schema.Literals(sizes),
  settings: Schema.Record(Schema.String, Schema.String),
  finish: Schema.Literals(finishes),
  opacity: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
  blur: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 40 })),
  moved: Schema.optional(Schema.Int),
  phoneX: Schema.optional(coordinate),
  phoneY: Schema.optional(coordinate),
  x: Schema.optional(coordinate),
  y: Schema.optional(coordinate),
  stack: Schema.optional(Schema.String),
  rotate: Schema.optional(Schema.Literals(["Manual", "Minute", "Hourly", "Activity"])),
  title: Schema.optional(Schema.String),
  width: Schema.optional(coordinate),
  height: Schema.optional(coordinate)
})

/** @internal */
export type Tile = typeof tile.Type
/** @internal */
export type Size = Tile["size"]

const board = Schema.Struct({
  // The saved layout's format. A board saved before it existed reads as format 1.
  format: Schema.Literal(1).pipe(Schema.withDecodingDefaultKey(Effect.succeed(1 as const))),
  locked: Schema.Boolean,
  favorites: Schema.Array(Schema.String),
  tiles: Schema.Array(tile).check(
    Schema.isMaxLength(128),
    Schema.makeFilter((items) => new Set(items.map((t) => t.id)).size === items.length)
  )
})

/** @internal */
export const decodeBoard = Schema.decodeOption(Schema.fromJsonString(board))
/** @internal */
export type Board = typeof board.Type

/** @internal */
export const emptyBoard: Board = { format: 1, tiles: [], favorites: [], locked: false }

/** @internal */
export function createTile(template: string, size: Size, id: string = crypto.randomUUID()): Tile {
  return { id, template, size, finish: "Glass", opacity: 85, blur: 20, settings: {} }
}

/** @internal */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** @internal */
export function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/** @internal */
export function groups(tiles: ReadonlyArray<Tile>) {
  const result = new Map<string, Array<Tile>>()
  for (const t of tiles) {
    const key = t.stack ?? t.id
    const group = result.get(key)
    if (group) group.push(t)
    else result.set(key, [t])
  }
  return [...result.values()]
}

/**
 * The cells each card takes. Cards the owner placed keep their cells, and width changes never rewrite them. On a wide
 * desktop the others stack down the right edge while they fit in `rows`, so icons keep the rest of the screen. On a
 * phone, and once the screen is full, they fill row by row.
 * @internal
 */
export function arrange(cards: Array<Array<Tile>>, columns: number, mobile: boolean, rows = 0) {
  const placed = new Map<string, Rect>()
  const occupied: Array<Rect> = []
  const x = (t: Tile) => mobile ? t.phoneX : t.x
  const rank = (t: Tile) => x(t) === undefined ? 1 : -(t.moved ?? 0)
  for (const [t] of cards.toSorted(([a], [b]) => rank(a) - rank(b))) {
    const [wide, high] = t.size.split("x").map(Number)
    const w = Math.min(columns, Math.max(1, t.width ?? wide))
    const h = Math.max(1, Math.min(6, t.height ?? high))
    const space = { w, h, x: Math.min(columns - w, x(t) ?? 0), y: (mobile ? t.phoneY : t.y) ?? 0 }
    const free = () => !occupied.some((other) => intersects(space, other))
    const stack = () => {
      if (mobile) return false

      for (space.x = columns - w; space.x >= 0; space.x--) {
        for (space.y = 0; space.y + h <= rows; space.y++) {
          if (free()) return true
        }
      }

      return false
    }
    if ((x(t) === undefined || !free()) && !stack()) {
      for (let i = 0;; i++) {
        space.y = Math.floor(i / (columns - w + 1))
        const offset = i % (columns - w + 1)
        space.x = mobile ? offset : columns - w - offset
        if (free()) break
      }
    }
    occupied.push(space)
    placed.set(t.id, space)
  }
  return placed
}
