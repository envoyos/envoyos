/**
 * Widget material and foreground. Sample only the local poster, once per image.
 * @stability unstable
 * @since 0.0.1
 */
import { type CSSProperties, type ReactNode, useEffect, useState } from "react"

import type { Tile } from "../model/board.ts"

/** @internal */
export function useBackdrop(src: string) {
  const [colors, set] = useState<Uint8ClampedArray>()
  useEffect(() => {
    set(undefined)
    if (!src) return
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = 32
      canvas.height = 18
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.drawImage(image, 0, 0, 32, 18)
      set(ctx.getImageData(0, 0, 32, 18).data)
    }
    image.src = src
    return () => {
      image.onload = null
    }
  }, [src])
  return (x: number, y: number) => {
    if (!colors) return false
    const i = (Math.min(17, Math.floor(y * 18)) * 32 + Math.min(31, Math.floor(x * 32))) * 4
    return colors[i] * .21 + colors[i + 1] * .72 + colors[i + 2] * .07 > 156
  }
}

// The tint of each kind of widget, at the top right corner of its glass.
const washes: Record<string, string> = {
  "note": "#f2b632",
  "clock": "#5b9bf8",
  "countdown": "#a078f5",
  "links": "#2cc4b2",
  "calendar": "#ff6966",
  "activity": "#4ab0f5",
  "native/analog": "#f79a4b",
  "native/checklist": "#5d95f7",
  "native/device": "#7f86f5",
  "native/storage": "#3fb2f2",
  "native/inbox": "#3fb2f2",
  "native/approvals": "#2bc496",
  "native/runs": "#fb9045",
  "native/health": "#a078f5",
  "native/github": "#a078f5",
  "native/deployments": "#2cc4b2",
  "native/day": "#ef9c39",
  "native/digital": "#8693fa",
  "native/sun": "#ffb433",
  "native/weather": "#36aff8",
  "native/moon": "#8d86ee",
  "native/focus": "#fb7662",
  "native/habits": "#2bc496",
  "native/agenda": "#ff6966",
  "native/quote": "#ac83e6",
  "native/capture": "#eeb442",
  "native/photos": "#4ab8e9",
  "native/music": "#f6689c",
  "native/network": "#1bcf95"
}

/** @internal */
export function Surface(
  { tile, kind = tile.template, bright = false, stacked = false, children }: {
    tile: Tile
    /** What the widget is, when its template is only an id, as for the owner's own cards. */
    kind?: string
    bright?: boolean
    stacked?: boolean
    children: ReactNode
  }
) {
  const plain = tile.finish === "Transparent"
  const solid = tile.finish === "Solid" || tile.finish === "Original"
  const color = tile.finish === "Tinted"
    ? "color-mix(in srgb,var(--color-accent-solid) 25%,var(--color-panel))"
    : "var(--color-panel)"
  const wash = washes[kind]
  const glow = wash && (tile.finish === "Glass" || tile.finish === "Original")
    ? "radial-gradient(ellipse at 90% 0%," + wash + (solid ? "55" : "29") + ",transparent 82%),"
    : ""
  const style: CSSProperties = {
    background: glow + (tile.finish === "Original" ?
      "linear-gradient(145deg,color-mix(in srgb,var(--color-accent-solid) 18%,var(--color-panel)),var(--color-panel))" :
      plain
      ? "transparent"
      : solid
      ? color
      : "color-mix(in srgb," + color + " " + tile.opacity + "%,transparent)"),
    backdropFilter: plain || solid || !tile.blur ? undefined : "blur(" + tile.blur + "px) saturate(135%)",
    filter: tile.finish === "Monochrome" ? "grayscale(1)" : undefined
  }
  return (
    <div
      style={style}
      data-contrast={plain || (!solid && tile.opacity < 38) ? bright ? "dark" : "light" : undefined}
      className={"home-widget @container-size relative size-full overflow-auto overscroll-contain rounded-[22px] text-[13px] text-ink [scrollbar-width:none] " +
        (tile.template.startsWith("web-") ? "" : "px-4 py-3 ") +
        (stacked ? " pb-8! " : "") +
        (plain
          ? ""
          : "shadow-[0_1px_3px_#0002,0_6px_18px_#00000018,inset_0_1px_0_#ffffff40,inset_0_0_0_1px_#ffffff17]")}
    >
      {children}
    </div>
  )
}
