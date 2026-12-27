/**
 * Inert, scaled previews share the desktop renderer without mounting providers.
 * @stability unstable
 * @since 0.0.1
 */
import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Tile } from "../model/board.ts"
import { Surface } from "./Surface.tsx"
import { TileContent } from "./TileContent.tsx"

/**
 * What a preview sits on: the colours of the default wallpaper, so a glass finish shows as it will on the desktop.
 * @internal
 */
export const mat =
  "bg-linear-to-br from-[#5b6fd6]/45 via-[#8a7bd0]/35 to-[#f0a08a]/40 dark:from-[#3a4aa8]/60 dark:via-[#54408a]/50 dark:to-[#b0604f]/45"

/** @internal */
export function WidgetPreview(
  { board, tile, large = false, live = false }: { board: DesktopBoard; tile: Tile; large?: boolean; live?: boolean }
) {
  const [w, h] = tile.size.split("x").map(Number)
  const width = (tile.width ?? w) * 150 - 14
  const height = (tile.height ?? h) * 150 - 14
  const ratio = large ? Math.min(1, 360 / width, 360 / height) : Math.min(1, 204 / width, (live ? 132 : 170) / height)

  return (
    <div
      inert
      className="pointer-events-none shrink-0 text-left motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/preview:-translate-y-0.5 motion-safe:group-active/preview:scale-[.97]"
      style={{ width: width * ratio, height: height * ratio }}
    >
      <div style={{ width, height, transform: "scale(" + ratio + ")", transformOrigin: "top left" }}>
        <Surface tile={live ? tile : { ...tile, blur: 0 }} kind={board.kind(tile.template)}>
          <TileContent board={board} tile={tile} sample />
        </Surface>
      </div>
    </div>
  )
}
