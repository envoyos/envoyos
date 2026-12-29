/**
 * Desktop shortcuts, folder drop targets and mobile pages.
 * @stability unstable
 * @since 0.0.1
 */
import { AppArtwork } from "@envoyos/react-host/AppArtwork"
import { Button } from "@envoyos/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from "@envoyos/ui/context-menu"
import { useLayoutEffect, useRef, useState } from "react"

import { intersects, type Rect } from "../../widgets/model/board.ts"
import { type App, type Desktop, tileOf } from "../model/desktop.ts"

/** @internal */
export function Shortcuts(
  { desktop, visible, show, edit, folder, size, reserved }: {
    reserved: Array<Rect>
    desktop: Desktop
    visible: boolean
    show: (id: string) => void
    edit: (id: string) => void
    folder: (id: string) => void
    size: number
  }
) {
  const { layout, update, apps } = desktop
  const [selection, select] = useState<Array<string>>([])
  const [focused, focus] = useState<string>()
  const [page, turn] = useState(0)
  const shortcuts = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [bounds, resize] = useState({ width: 0, height: 0 })
  const start = useRef<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    const element = grid.current!
    const observer = new ResizeObserver(([entry]) =>
      resize({ width: entry.contentRect.width, height: entry.contentRect.height })
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const unit = size + 48
  const rows = Math.max(1, Math.floor(bounds.height / unit))
  const placed = new Map<number, string>()
  const list = apps.filter((item) => !layout.hidden.includes(item.id) && !layout.parents[item.id])

  function occupied(cell: number) {
    return reserved.some((rect) =>
      intersects(rect, { x: Math.floor(cell / rows) * 96, y: cell % rows * unit, w: 94, h: unit })
    )
  }

  // A widget may push the last icon beyond the visible columns. Include those cells in drop targets.
  let capacity = 0
  let cells = 0
  while (capacity < list.length) {
    if (!occupied(cells)) capacity++
    cells++
  }

  const columns = Math.max(1, Math.floor(bounds.width / 96), Math.ceil(cells / rows))
  const pages = Math.ceil(list.length / 16)
  const current = Math.max(0, Math.min(page, pages - 1))
  for (const app of list) {
    const cell = layout.cells[app.id]
    if (Number.isInteger(cell) && cell >= 0 && cell < columns * rows && !occupied(cell) && !placed.has(cell)) {
      placed.set(cell, app.id)
    }
  }
  const assigned = new Set(placed.values())
  let next = 0
  for (const app of list) {
    if (assigned.has(app.id)) continue
    while (placed.has(next) || occupied(next)) next++
    placed.set(next, app.id)
  }
  // One icon is in the tab order: the last one focused, or the first.
  const roving = list.some((app) => app.id === focused) ? focused : list[0]?.id
  const positions = new Map([...placed].map(([cell, id]) => [id, cell]))
  function move(id: string, cell: number) {
    const from = positions.get(id)
    if (from === undefined || occupied(cell) || cell < 0 || cell >= columns * rows) return
    const swap = placed.get(cell)
    update({ cells: { ...layout.cells, [id]: cell, ...swap ? { [swap]: from } : {} } })
  }
  function launch(app: App) {
    if (app.folder) folder(app.id)
    else location.assign(app.href)
  }
  return (
    <div
      ref={grid}
      className="relative min-w-0 flex-1"
      onTouchStart={(e) => {
        const point = e.touches[0]
        start.current = { x: point.clientX, y: point.clientY }
      }}
      onTouchEnd={(e) => {
        const point = e.changedTouches[0]
        if (
          start.current && Math.abs(point.clientX - start.current.x) > 65 &&
          Math.abs(point.clientY - start.current.y) < 40
        ) {
          turn(Math.max(0, Math.min(pages - 1, current + (point.clientX < start.current.x ? 1 : -1))))
        }
        start.current = null
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-envoyos-app")) e.preventDefault()
      }}
      onDrop={(e) => {
        const viewport = shortcuts.current
        if (!viewport) return
        const rect = viewport.getBoundingClientRect()
        const col = Math.floor((e.clientX - rect.left + viewport.scrollLeft) / 96)
        const row = Math.floor((e.clientY - rect.top + viewport.scrollTop) / unit)
        move(
          e.dataTransfer.getData("application/x-envoyos-app"),
          Math.min(columns - 1, col) * rows + Math.min(rows - 1, row)
        )
      }}
    >
      <ContextMenu
        onAction={(action) => {
          if (action === "sort") {
            update({
              cells: Object.fromEntries(list.toSorted((a, b) => a.name.localeCompare(b.name)).map((a, i) => [a.id, i]))
            })
          } else show(action)
        }}
      >
        {/* The menu bar offers the same commands, so the background stays out of the tab order and draws no ring. */}
        <ContextMenuTrigger
          tabIndex={-1}
          className="absolute inset-0 outline-none! shadow-none!"
          data-desktop-background
          onClick={() => select([])}
        />
        <ContextMenuContent className="pointer-events-auto">
          <ContextMenuItem value="new:folder">New folder</ContextMenuItem>
          <ContextMenuItem value="new:link">New shortcut</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem value="sort">Sort by name</ContextMenuItem>
          <ContextMenuItem value="gallery">Add widgets…</ContextMenuItem>
          <ContextMenuItem value="arrange">Edit widgets</ContextMenuItem>
          <ContextMenuItem value="wallpapers">Change wallpaper…</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {visible && (
        <div
          ref={shortcuts}
          role="listbox"
          aria-label="Desktop shortcuts"
          aria-multiselectable="true"
          aria-orientation="vertical"
          className="pointer-events-none relative grid grid-cols-4 items-start gap-y-4 max-md:min-h-52 md:absolute md:inset-0 md:auto-cols-[96px] md:grid-flow-col md:grid-cols-none md:gap-y-0 md:overflow-auto"
          style={{ gridAutoRows: unit }}
        >
          {list.map((app, index) => {
            const cell = positions.get(app.id) ?? 0
            const selected = selection.includes(app.id)
            const group = selected ? selection : [app.id]
            return (
              <ContextMenu
                key={app.id}
                onAction={(action) => {
                  if (action === "launch") launch(app)
                  if (action === "pin") desktop.pin(app.id)
                  if (action === "edit") edit(app.id)
                  if (action === "hide") update({ hidden: [...layout.hidden, ...group] })
                }}
              >
                <ContextMenuTrigger
                  className={(Math.floor(index / 16) !== current ? "max-md:hidden " : "") +
                    "group/shortcut pointer-events-auto mx-auto grid w-fit max-w-[92px] justify-items-center gap-0.5 rounded-xl p-0.5 text-white max-md:col-auto! max-md:row-auto!"}
                  role="option"
                  aria-selected={selected}
                  tabIndex={app.id === roving ? 0 : -1}
                  onFocus={() => focus(app.id)}
                  title={app.name}
                  style={{ gridRow: cell % rows + 1, gridColumn: Math.floor(cell / rows) + 1 }}
                  data-app={app.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-envoyos-app", app.id)
                    e.dataTransfer.effectAllowed = "move"
                  }}
                  onDragOver={(e) => {
                    if (app.folder) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    if (!app.folder) return
                    const id = e.dataTransfer.getData("application/x-envoyos-app")
                    if (!apps.some((a) => a.id === id && !a.folder)) return
                    e.preventDefault()
                    e.stopPropagation()
                    const members = selection.includes(id) ? selection : [id]
                    update({
                      parents: {
                        ...layout.parents,
                        ...Object.fromEntries(
                          apps.filter((a) => !a.folder && members.includes(a.id)).map((a) => [a.id, app.id])
                        )
                      }
                    })
                    select([])
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      launch(app)
                    }
                    if (e.key === "F2") edit(app.id)
                    // Shift+F10 and the Menu key open this icon's menu where the browser does not.
                    if (e.key === "ContextMenu" || e.shiftKey && e.key === "F10") {
                      e.preventDefault()
                      const { left, top } = e.currentTarget.getBoundingClientRect()
                      e.currentTarget.dispatchEvent(
                        new MouseEvent("contextmenu", { bubbles: true, clientX: left + 8, clientY: top + 8 })
                      )
                    }
                    if (!e.altKey) {
                      const step = new Map([["ArrowDown", 1], ["ArrowUp", -1], ["Home", -index], ["End", list.length]])
                        .get(e.key)
                      const target = step === undefined
                        ? undefined
                        : list[Math.max(0, Math.min(list.length - 1, index + step))]
                      if (target) {
                        e.preventDefault()
                        shortcuts.current?.querySelector<HTMLElement>("[data-app='" + CSS.escape(target.id) + "']")
                          ?.focus()
                      }
                    }
                    if (e.altKey) {
                      const step = new Map([
                        ["ArrowDown", 1],
                        ["ArrowUp", -1],
                        ["ArrowLeft", -rows],
                        ["ArrowRight", rows]
                      ]).get(e.key)
                      if (step) {
                        e.preventDefault()
                        move(app.id, cell + step)
                      }
                    }
                  }}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) {
                      select(selected ? selection.filter((i) => i !== app.id) : [...selection, app.id])
                    } else if (matchMedia("(max-width:767px), (pointer:coarse)").matches) launch(app)
                    else select([app.id])
                  }}
                  onDoubleClick={() => {
                    if (!matchMedia("(max-width:767px), (pointer:coarse)").matches) launch(app)
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none rounded-xl p-1 group-hover/shortcut:bg-white/10 group-aria-selected/shortcut:bg-white/25 group-data-open/shortcut:bg-white/20"
                  >
                    <span className="block drop-shadow-md" style={{ width: size, height: size }}>
                      <AppArtwork id={tileOf(app)} name={app.name} src={app.src} />
                    </span>
                  </span>
                  <span
                    className="max-w-full truncate rounded px-1.5 py-0.5 text-xs font-semibold [text-shadow:0_1px_3px_#000,0_0_8px_#0009] data-[selected=true]:bg-accent-solid"
                    data-selected={selected}
                  >
                    {app.name}
                  </span>
                </ContextMenuTrigger>
                <ContextMenuContent className="pointer-events-auto">
                  <ContextMenuItem value="launch">Open</ContextMenuItem>
                  {!app.folder && (
                    <ContextMenuItem value="pin">
                      {desktop.dock.slice(0, 5).some((a) => a.id === app.id) ? "Unpin from dock" : "Pin to dock"}
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem value="edit">Rename…</ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem value="hide">
                    Hide {group.length > 1 ? group.length + " shortcuts" : "from desktop"}
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            )
          })}
        </div>
      )}
      {visible && pages > 1 && (
        <div className="relative flex justify-center gap-1 md:hidden">
          {Array.from({ length: pages }, (_, i) => (
            <Button
              variant="unstyled"
              size="custom"
              className="grid size-7 place-items-center rounded-full"
              key={i}
              aria-label={"Desktop page " + (i + 1)}
              aria-current={i === current ? "page" : undefined}
              onClick={() => turn(i)}
            >
              <span
                className={"size-2 rounded-full shadow-sm transition-colors " +
                  (i === current ? "bg-white" : "bg-white/45")}
              />
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
