import { createContext, type SVGAttributes, use } from "react"
import type { SceneLayer } from "../model/gallery.ts"

/** @internal */
export const Playback = createContext({ speed: 100, disabled: new Set<string>() })

/** @internal */
export function Motion({ layer, as: Animation, dur, begin = "0s", ...props }: SVGAttributes<SVGElement> & {
  layer: SceneLayer
  as: "animate" | "animateTransform" | "animateMotion"
  dur: string
  begin?: string
}) {
  const { speed, disabled } = use(Playback)
  if (disabled.has(layer)) return null
  return (
    <Animation
      data-motion={layer}
      {...props}
      begin={parseFloat(begin) * 100 / speed + "s"}
      dur={parseFloat(dur) * 100 / speed + "s"}
    />
  )
}
