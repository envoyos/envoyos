/**
 * Keep the gallery passive and dispatch only to trusted renderers. Live and custom widgets load when a tile shows one.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense } from "react"

import { BuiltInCard } from "../../home/components/BuiltInCard.tsx"
import { sampleCard } from "../../home/model/templates.ts"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Tile } from "../model/board.ts"
import { NativeCard } from "../native/NativeCard.tsx"
import { WebCard } from "../web/WebCard.tsx"

const LiveCard = lazy(() => import("../app/LiveCard.tsx").then((module) => ({ default: module.LiveCard })))
const Composition = lazy(() => import("../builder/Composition.tsx").then((module) => ({ default: module.Composition })))

interface Props {
  board: DesktopBoard
  tile: Tile
  sample?: boolean
  active?: boolean
}

/** @internal */
export function TileContent({ board, tile, sample = false, active = true }: Props) {
  const { id, template, size, settings } = tile
  const item = board.original(template) ?? (sample ? sampleCard(template) : undefined)
  const native = board.native(template)
  const props = {
    instance: id,
    size,
    settings,
    sample,
    active: active && !sample,
    preview: board.preview,
    items: board.items,
    onConfigure: () => board.select(id),
    save: (next: Record<string, string>) => {
      if (!sample) board.patch(tile, { settings: next })
    }
  }

  if (native) return <NativeCard kind={native.id} {...props} />
  if (board.device(template)) return <WebCard {...props} id={template} library={board.library} />
  if (template === "custom") {
    return (
      <Suspense fallback={null}>
        <Composition {...props} />
      </Suspense>
    )
  }
  if (!item) return null
  if (item.source === "app" && item.widget.kind === "live") {
    return (
      <Suspense fallback={null}>
        <LiveCard item={item} {...props} />
      </Suspense>
    )
  }

  return <BuiltInCard item={item} show={board.show} edit={() => board.edit(item.id)} />
}
