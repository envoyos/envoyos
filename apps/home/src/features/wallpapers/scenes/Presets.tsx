/**
 * Starting positions and stills for the effects palette.
 * @stability unstable
 * @since 0.0.1
 */
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { Button } from "@envoyos/ui/button"
import {
  CloudIcon,
  DropletIcon,
  FilterLinesIcon,
  ImageIcon,
  SparklesIcon,
  StarIcon,
  SunIcon,
  SunMoonIcon
} from "@envoyos/ui/icons"
import { useEffect, useRef } from "react"

import { paintHills, paintScene } from "./Layers.ts"

/** @internal */
export type Layer = Scene["layers"][number]
type Kind = Exclude<Layer["kind"], "image">

/** @internal */
export const labels = {
  hills: { title: "Hills", Icon: SunMoonIcon },
  clouds: { title: "Clouds", Icon: CloudIcon },
  fog: { title: "Fog", Icon: FilterLinesIcon },
  light: { title: "Light", Icon: SunIcon },
  water: { title: "Water", Icon: DropletIcon },
  rain: { title: "Rain", Icon: DropletIcon },
  snow: { title: "Snow", Icon: StarIcon },
  fireflies: { title: "Fireflies", Icon: SparklesIcon },
  image: { title: "Artwork", Icon: ImageIcon }
}

const effects: ReadonlyArray<Kind> = ["hills", "clouds", "fog", "light", "water", "rain", "snow", "fireflies"]

const defaults = {
  hills: { color: "#dd7997", depth: 10 },
  clouds: { color: "#ffe2bc", height: 35, opacity: 44, speed: 60, depth: 20 },
  light: { color: "#ffe996", x: 34, width: 50, y: 15, height: 65, opacity: 65, mask: "ellipse" },
  fog: { color: "#c9d2ff", y: 35, height: 65, opacity: 55, depth: 18 },
  rain: { color: "#d6edff", opacity: 60 },
  snow: { color: "#ffffff", depth: 35 },
  water: { color: "#121e5d", y: 72, height: 28 },
  fireflies: { color: "#ffd752", y: 50, height: 50, depth: 50 }
} as const

/** @internal */
export const frame = {
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  speed: 100,
  depth: 0,
  opacity: 100,
  color: "#ffffff",
  visible: true,
  mask: "rectangle"
} as const

function preset(kind: Kind): Layer {
  return { ...frame, kind, ...defaults[kind] }
}

/** @internal */
export const sunrise: Scene = {
  version: 1,
  background: "#18223d",
  lighting: "day",
  tint: "#db83c3",
  strength: 0,
  layers: [preset("hills"), preset("clouds"), preset("water"), preset("fireflies")]
}

/** @internal */
export function Presets({ add, disabled }: { add: (layer: Layer) => void; disabled: boolean }) {
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const preview = document.createElement("canvas")
    preview.width = 1600
    preview.height = 900

    const context = preview.getContext("2d")
    const artwork = new Map([[defaults.hills.color, paintHills(defaults.hills.color)]])

    if (!context) return

    list.current?.querySelectorAll("canvas").forEach((tile, index) => {
      const kind = effects[index]!
      const layer = preset(kind)
      const night = ["snow", "rain", "fireflies"].includes(kind)
      const layers = night ? [{ ...layer, y: 0, height: 100, opacity: 100 }] : [
        preset("hills"),
        { ...layer, opacity: 100 }
      ]
      const zoom = night ? 0.28 : 1

      paintScene(context, { ...sunrise, layers }, artwork, 1, 0, { x: 0, y: 0 })
      tile.getContext("2d")?.drawImage(
        preview,
        220 * (1 - zoom),
        150 * (1 - zoom),
        1600 * zoom,
        900 * zoom,
        0,
        0,
        tile.width,
        tile.height
      )
    })
  }, [])

  return (
    <div ref={list} className="grid grid-cols-4 gap-2 @min-[700px]:grid-cols-8">
      {effects.map((kind) => (
        <Button
          variant="unstyled"
          size="custom"
          key={kind}
          aria-label={"Add " + labels[kind].title}
          disabled={disabled}
          onClick={() => add(preset(kind))}
          className="group flex min-w-0 flex-col items-center gap-1 rounded-lg text-xs text-fg-muted hover:text-ink disabled:opacity-45"
        >
          <canvas
            width={160}
            height={90}
            aria-hidden
            className="aspect-video w-full rounded-md shadow-hairline group-hover:ring-2 group-hover:ring-accent"
          />
          {labels[kind].title}
        </Button>
      ))}
    </div>
  )
}
