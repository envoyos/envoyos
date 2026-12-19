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

/** @internal */
export function Surface({ tile, bright = false, children }: { tile: Tile; bright?: boolean; children: ReactNode }) {
  const plain = tile.finish === "Transparent"
  const solid = tile.finish === "Solid" || tile.finish === "Original"
  const color = tile.finish === "Tinted"
    ? "color-mix(in srgb,var(--color-accent-solid) 25%,var(--color-panel))"
    : "var(--color-panel)"
  const style: CSSProperties = {
    background: tile.finish === "Original" ?
      "linear-gradient(145deg,color-mix(in srgb,var(--color-accent-solid) 18%,var(--color-panel)),var(--color-panel))" :
      plain
      ? "transparent"
      : solid
      ? color
      : "color-mix(in srgb," + color + " " + tile.opacity + "%,transparent)",
    backdropFilter: plain || solid || !tile.blur ? undefined : "blur(" + tile.blur + "px) saturate(135%)",
    filter: tile.finish === "Monochrome" ? "grayscale(1)" : undefined
  }
  return (
    <div
      style={style}
      data-contrast={plain || (!solid && tile.opacity < 38) ? bright ? "dark" : "light" : undefined}
      className={"home-widget @container relative size-full overflow-auto overscroll-contain rounded-[22px] text-[13px] text-ink [scrollbar-width:none] " +
        (tile.template.startsWith("web-") ? "" : "p-3.5 ") +
        (plain ? "" : "shadow-[0_4px_20px_#0000001c,inset_0_0_0_1px_#ffffff26]")}
    >
      {children}
    </div>
  )
}
