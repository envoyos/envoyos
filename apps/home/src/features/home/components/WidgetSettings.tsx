/**
 * Desktop widget visibility, instance settings and personal templates.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ActivityIcon,
  BarChart3Icon,
  CalendarIcon,
  ChartLineIcon,
  EllipsisIcon,
  FileTextIcon,
  LayersIcon,
  LayoutGridIcon,
  Link2,
  ListIcon,
  PlusIcon,
  SlidersHorizontalIcon
} from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

import type { DesktopBoard } from "../../widgets/hooks/useBoard.ts"
import type { Tile } from "../../widgets/model/board.ts"
import { templates } from "../model/templates.ts"
import type { Widget } from "../model/widgets.ts"

const contributionIcons = {
  live: ActivityIcon,
  text: FileTextIcon,
  metric: BarChart3Icon,
  trend: ChartLineIcon,
  shortcuts: Link2,
  list: ListIcon
}

function mark(board: DesktopBoard, key: string, item?: Widget) {
  if (item?.source === "personal") return templates[item.widget.kind].icon
  if (item?.source === "app") return contributionIcons[item.widget.kind ?? "text"]
  if (item?.source === "system") return item.counters ? ActivityIcon : CalendarIcon

  return board.native(key)?.icon ?? LayersIcon
}

function WidgetRow({ board, entry }: { board: DesktopBoard; entry: Tile | Widget }) {
  const { widgets, move, toggle, small, resize } = board.classic
  const tile = "template" in entry ? entry : undefined
  const key = tile?.template ?? entry.id
  const item = "source" in entry ? entry : entry.id === key ? board.original(key) : undefined
  const Icon = mark(board, key, item ?? board.original(key))
  const name = "source" in entry ? entry.name : board.title(entry)
  const index = item ? widgets.indexOf(item) : -1
  const compact = tile ? tile.size.endsWith("x1") : small.has(key)
  const next = compact ? "2x2" : "2x1"
  const locked = board.state.locked
  const dimensions = tile?.width ? tile.width + " × " + tile.height : tile?.size.replace("x", " × ")

  return (
    <div className="flex min-h-12 items-center gap-2 px-3 py-2 transition-colors hover:bg-hover focus-within:bg-hover">
      <Icon size={16} className={tile ? "shrink-0 text-accent" : "shrink-0 text-icon"} />
      <span className="mr-auto min-w-0 truncate font-medium" title={name}>{name}</span>
      {tile && (
        <>
          {tile.stack && <LayersIcon size={14} className="text-icon" aria-label="Stacked" />}
          <span className="hidden text-xs tabular-nums text-fg-muted @min-[360px]:block">{dimensions}</span>
          <IconButton aria-label={"Settings for " + name} onClick={() => board.select(tile.id)}>
            <SlidersHorizontalIcon size={15} />
          </IconButton>
        </>
      )}
      {item && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger variant="ghost" size="icon" aria-label={"Options for " + name}>
              <EllipsisIcon size={15} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {item.source === "personal" && (
                <DropdownMenuItem onSelect={() => board.edit(item.id)}>Edit content</DropdownMenuItem>
              )}
              <DropdownMenuItem
                disabled={locked || !(tile ? board.allowed(tile) : board.options(key)).includes(next)}
                onSelect={() => {
                  if (tile) {
                    board.place(tile, { size: next })
                  }

                  if (small.has(key) === compact) resize(key)
                }}
              >
                {compact ? "Expand" : "Compact"}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={locked || index === 0} onSelect={() => move(key, widgets[index - 1].id)}>
                Move up
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={locked || index === widgets.length - 1}
                onSelect={() => move(key, widgets[index + 1].id)}
              >
                Move down
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Switch
            aria-label={"Show " + name}
            checked={!!tile}
            onCheckedChange={() => {
              if (!tile) {
                board.enable()
              }

              toggle(item)
            }}
          />
        </>
      )}
    </div>
  )
}

/** @internal */
export function WidgetSettings(
  { board, visible, toggleVisible }: { board: DesktopBoard; visible: boolean; toggleVisible: () => void }
) {
  const { widgets, hidden } = board.classic
  const available = widgets.filter((item) => hidden.has(item.id))
  const list = "divide-y divide-hairline overflow-hidden rounded-xl border border-hairline"

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="mr-auto flex items-center gap-3 py-1 font-medium">
          <Switch checked={visible} onCheckedChange={toggleVisible} /> Show widgets
        </Label>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => board.show("arrange")}>
            <LayoutGridIcon size={14} /> Edit layout
          </Button>
          <Button onClick={() => board.show("gallery")}>
            <PlusIcon size={14} />Add widgets
          </Button>
        </div>
      </div>
      <section>
        <h3 className="mb-2 font-semibold">Quick add</h3>
        <div className="grid grid-cols-2 gap-2 @min-[580px]:grid-cols-4">
          {Object.entries(templates).map(([kind, template]) => (
            <Button
              variant="unstyled"
              size="custom"
              key={kind}
              className="group/template flex min-w-0 flex-col items-start gap-2 rounded-xl bg-field-2/60 px-3 py-3 text-xs font-medium transition-colors hover:bg-hover active:bg-pressed"
              onClick={() => board.edit(kind)}
            >
              <span className="flex w-full items-center justify-between">
                <template.icon size={20} className={template.color} />
                <PlusIcon size={14} className="text-icon group-hover/template:text-accent" />
              </span>
              {template.name}
            </Button>
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-2 font-semibold">
          On desktop <span className="ml-1 text-xs font-normal text-fg-muted">{board.tiles.length}</span>
        </h3>
        <div className={list}>
          {board.tiles.map((tile) => <WidgetRow key={tile.id} board={board} entry={tile} />)}
          {!board.tiles.length && (
            <p className="p-4 text-xs text-fg-muted">Choose a widget from the gallery to get started.</p>
          )}
        </div>
      </section>
      {available.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold">Available widgets</h3>
          <div className={list}>{available.map((item) => <WidgetRow key={item.id} board={board} entry={item} />)}</div>
        </section>
      )}
    </div>
  )
}
