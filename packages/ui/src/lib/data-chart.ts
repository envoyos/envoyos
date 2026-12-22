/**
 * Pure geometry and number helpers shared by the charts.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Corner radius, in pixels, of every donut slice and gauge end: rounded enough to look finished, flat enough to read
 * as a ring.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export const RING_CORNER = 3

/**
 * Width, in pixels, of the gap between donut slices and between a gauge's fill and its track. The gap keeps
 * parallel edges from the inner to the outer edge at any ring size.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export const RING_GAP = 3

/**
 * A point in the SVG coordinates of a chart.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export interface Point {
  readonly x: number
  readonly y: number
}

/**
 * Rounds a maximum up to 1, 2, 2.5 or 5 times a power of ten so gridlines land on even numbers. An empty,
 * zero or non-finite series gets `steps`, so the axis still draws one unit per gridline.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function niceMax(value: number, steps = 4): number {
  if (!(Number.isFinite(value) && value > 0)) {
    return steps
  }
  const raw = value / steps
  const power = 10 ** Math.floor(Math.log10(raw))
  const unit = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw) ?? 10

  return unit * power * steps
}

/**
 * Evenly spaced axis values from 0 to `max`, `steps + 1` of them.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function ticks(max: number, steps = 4): ReadonlyArray<number> {
  return Array.from({ length: steps + 1 }, (_, index) => (max / steps) * index)
}

/**
 * Draws a smooth path through points ordered by x. Each segment stays between its endpoint values.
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

/**
 * Whole percentages of the total for each value, rounded by largest remainder so they add up to exactly 100.
 * Every share is 0 when the total is not positive.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function percentShares(values: ReadonlyArray<number>): ReadonlyArray<number> {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) {
    return values.map(() => 0)
  }

  const exact = values.map((value) => (value / total) * 100)
  const shares = exact.map(Math.floor)
  const left = 100 - shares.reduce((sum, share) => sum + share, 0)
  const byRemainder = exact
    .map((share, index) => ({ index, remainder: share - Math.floor(share) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)

  for (const { index } of byRemainder.slice(0, left)) {
    shares[index] = (shares[index] ?? 0) + 1
  }

  return shares
}

/**
 * Every nth label, so an axis never shows more than `max`.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function sparseLabels(count: number, max: number): ReadonlySet<number> {
  if (count <= 0) {
    return new Set()
  }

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
