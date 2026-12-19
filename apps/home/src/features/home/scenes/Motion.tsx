/**
 * Omit muted SVG timelines from the running scene and mark the rest for export.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, type SVGAttributes, use } from "react"

import type { SceneLayer } from "../model/gallery.ts"

/** @internal */
export const Playback = createContext<ReadonlySet<string>>(new Set())

/** @internal */
export function Motion({ layer, as: Animation, ...props }: SVGAttributes<SVGElement> & {
  layer: SceneLayer
  as: "animate" | "animateTransform" | "animateMotion"
  dur: string
  begin?: string
}) {
  const disabled = use(Playback)

  return disabled.has(layer) ? null : <Animation data-motion={layer} {...props} />
}
