/**
 * Keep the gallery passive and dispatch only to trusted renderers.
 * @stability unstable
 * @since 0.0.1
 */
import { Choice } from "../../../components/Choice.tsx"
import { ClassicCard } from "../../home/components/Widgets.tsx"
import { LiveCard } from "../app/LiveCard.tsx"
import { Composition } from "../builder/Composition.tsx"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Tile } from "../model/board.ts"
import { NativeCard, NativeSettings } from "../native/catalog.tsx"
import { WebCard, WebSettings } from "../web/WebWidgets.tsx"

interface Props {
  board: DesktopBoard
  tile: Tile
  sample?: boolean
  active?: boolean
  configure?: (settings: Record<string, string>) => void
}

/** @internal */
export function TileContent({ board, tile, sample = false, active = true, configure }: Props) {
  const { id, template, size, settings } = tile
  const item = board.original(template)
  const native = board.native(template)
  const props = {
    instance: id,
    size,
    settings,
    sample,
    active: active && !sample,
    preview: board.preview,
    items: board.items,
    show: board.show,
    onConfigure: () => board.select(id),
    save: configure ?? ((next: Record<string, string>) => {
      if (!sample) board.patch(tile, { settings: next })
    })
  }
  if (native) {
    return configure ? <NativeSettings kind={native.id} {...props} /> : <NativeCard kind={native.id} {...props} />
  }
  if (board.device(template)) {
    return configure
      ? <WebSettings {...props} id={template} library={board.library} />
      : <WebCard {...props} id={template} library={board.library} />
  }
  if (template === "custom") return configure ? null : <Composition {...props} />
  if (!item) return null
  if (item.source === "app" && item.widget.kind === "live") {
    if (configure) {
      return (
        <>
          {item.widget.settings?.map((s) => (
            <div className="grid gap-2" key={s.id}>
              {s.label}
              <Choice
                label={s.label}
                options={s.options.map((value) => ({ label: value, value }))}
                value={settings[s.id] ?? s.options[0]}
                onValueChange={(value) => configure({ ...settings, [s.id]: value })}
              />
            </div>
          ))}
        </>
      )
    }
    return <LiveCard item={item} {...props} />
  }
  if (configure) return null
  return <ClassicCard item={item} small={size.endsWith("x1")} show={board.show} edit={() => board.edit(item.id)} />
}
