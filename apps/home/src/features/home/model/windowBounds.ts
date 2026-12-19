/**
 * Desktop windows stay inside the available work area when it changes size.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const bounds = Schema.Struct({
  left: Schema.Finite,
  top: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite
})

/** @internal */
export type Bounds = typeof bounds.Type

/** @internal */
export type WindowLayout = typeof placement.Type["layout"]

/** @internal */
export type WorkArea = Pick<Bounds, "width" | "height">

const placement = Schema.Struct({
  layout: Schema.Literals(["free", "left", "right", "maximized"]),
  normal: Schema.optionalKey(bounds)
})

/** @internal */
export const decodePlacement = Schema.decodeOption(Schema.fromJsonString(placement))

const defaults: Record<string, [number, number]> = {
  gallery: [1016, 704],
  wallpapers: [1000, 670],
  settings: [720, 544],
  launcher: [660, 448],
  activity: [556, 520],
  about: [410, 330],
  shortcuts: [480, 408],
  folder: [528, 380]
}

/** @internal */
export function frameBounds(area: WorkArea, id: string, layout: WindowLayout, saved?: Bounds): Bounds {
  if (layout === "maximized") return { ...area, left: 0, top: 0 }

  if (layout !== "free") {
    const width = Math.floor((area.width - 8) / 2)
    return { width, height: area.height, left: layout === "left" ? 0 : area.width - width, top: 0 }
  }

  const [w, h] = defaults[id] ?? [540, 420]
  const width = Math.min(area.width, Math.max(340, saved?.width ?? w))
  const height = Math.min(area.height, Math.max(224, saved?.height ?? h))

  return {
    width,
    height,
    left: Math.min(area.width - width, Math.max(0, saved?.left ?? Math.round((area.width - width) / 2))),
    top: Math.min(area.height - height, Math.max(0, saved?.top ?? Math.round((area.height - height) / 2)))
  }
}

/** @internal */
export function dragBounds(area: WorkArea, start: Bounds, edge: string, dx: number, dy: number): Bounds {
  if (edge === "move") {
    return {
      ...start,
      left: Math.max(0, Math.min(area.width - start.width, start.left + dx)),
      top: Math.max(0, Math.min(area.height - start.height, start.top + dy))
    }
  }

  const right = start.left + start.width
  const bottom = start.top + start.height
  const left = edge.includes("w") ? Math.max(0, Math.min(right - 340, start.left + dx)) : start.left
  const top = edge.includes("n") ? Math.max(0, Math.min(bottom - 224, start.top + dy)) : start.top

  return {
    left,
    top,
    width: edge.includes("e") ? Math.min(area.width - left, Math.max(340, start.width + dx)) : right - left,
    height: edge.includes("s") ? Math.min(area.height - top, Math.max(224, start.height + dy)) : bottom - top
  }
}
