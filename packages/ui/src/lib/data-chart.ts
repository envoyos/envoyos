export interface Point {
  readonly x: number
  readonly y: number
}

/** Rounds a maximum up to 1, 2, 2.5 or 5 times a power of ten so gridlines land on even numbers. */
export function niceMax(value: number, steps = 4): number {
  if (value <= 0) {
    return steps
  }
  const raw = value / steps
  const power = 10 ** Math.floor(Math.log10(raw))
  const unit = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw) ?? 10
  return unit * power * steps
}

export function ticks(max: number, steps = 4): ReadonlyArray<number> {
  return Array.from({ length: steps + 1 }, (_, index) => (max / steps) * index)
}

/**
 * Draws a smooth path through points ordered by x. Each segment stays between its endpoint values.
 *
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function smoothPath(points: ReadonlyArray<Point>): string {
  const count = points.length
  const first = points[0]
  if (!first) {
    return ""
  }
  if (count < 3) {
    return points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join("")
  }
  const slopes: Array<number> = []
  for (let index = 0; index < count - 1; index++) {
    const a = points[index]
    const b = points[index + 1]
    slopes.push(a && b ? (b.y - a.y) / (b.x - a.x || 1) : 0)
  }
  const tangents = points.map((_, index) => {
    if (index === 0) {
      return slopes[0] ?? 0
    }
    if (index === count - 1) {
      return slopes[count - 2] ?? 0
    }
    const before = slopes[index - 1] ?? 0
    const after = slopes[index] ?? 0

    // The harmonic mean bounds each tangent by twice the smaller slope.
    return before * after <= 0 ? 0 : 2 * before * after / (before + after)
  })
  let path = `M${first.x},${first.y}`
  for (let index = 0; index < count - 1; index++) {
    const a = points[index]
    const b = points[index + 1]
    if (!a || !b) {
      continue
    }
    const third = (b.x - a.x) / 3
    path += `C${a.x + third},${a.y + (tangents[index] ?? 0) * third} ${b.x - third},${
      b.y - (tangents[index + 1] ?? 0) * third
    } ${b.x},${b.y}`
  }
  return path
}

/** Every nth label, so an axis never shows more than `max`. */
export function sparseLabels(count: number, max: number): ReadonlySet<number> {
  const every = Math.max(1, Math.ceil(count / max))
  const picks = new Set<number>()
  for (let index = 0; index < count; index += every) {
    picks.add(index)
  }
  const last = count - 1
  if (!picks.has(last)) {
    picks.delete(last - (last % every))
    picks.add(last)
  }
  return picks
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(
    value
  )
}
