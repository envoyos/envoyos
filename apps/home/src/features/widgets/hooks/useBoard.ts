/**
 * Bind the owner's layout and personal cards to the current installation catalog.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { usePreference } from "@envoyos/react/Access"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Cause, Exit, Option } from "effect"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { useWidgets } from "../../home/hooks/useWidgets.ts"
import type { Widget } from "../../home/model/widgets.ts"
import { removeMediaAtom } from "../atoms/media.ts"
import { type Board, createTile, decodeBoard, emptyBoard, sizes, type Tile } from "../model/board.ts"
import { nativeTemplates } from "../native/catalog.tsx"
import { useWebWidgets } from "../web/useWebWidgets.ts"

/** @internal */
export function useBoard(
  items: ReadonlyArray<Widget>,
  preview: boolean,
  show: (id: string) => void,
  enable: () => void
) {
  const classic = useWidgets(items)
  const scope = useHomeScope()
  const removeMedia = useAtomSet(removeMediaAtom(scope), { mode: "promiseExit" })
  const [raw, write] = usePreference("home.widgets.board", "{}", "json")
  const stored = useMemo<Board>(
    () => Option.getOrElse(decodeBoard(raw), () => emptyBoard),
    [raw]
  )
  // A drag or a typed title changes the board many times a second. Show each change at once and save the board
  // after 300 ms of quiet, when the page hides, or when the desktop closes.
  const [unsaved, keep] = useState<Board>()
  const pending = useRef<string | undefined>(undefined)
  const state = unsaved ?? stored
  const flush = useEffectEvent(() => {
    if (pending.current === undefined) return

    write(pending.current)
    pending.current = undefined
    keep(undefined)
  })

  useEffect(() => {
    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [])

  useEffect(() => {
    if (!unsaved) return

    const timer = setTimeout(flush, 300)
    return () => clearTimeout(timer)
  }, [unsaved])
  const [editing, setEditing] = useState(false)
  const [selected, open] = useState("")
  const [removing, confirm] = useState(false)

  function select(id: string, remove = false) {
    confirm(remove)
    open(id)
  }

  const [message, notify] = useState("")
  const [draft, edit] = useState("")
  const [builder, setBuilder] = useState("")

  function build(id: string) {
    setBuilder(id)
    if (id) show("gallery")
  }

  function commit(change: Partial<Board>) {
    const next = { ...state, ...change }
    const serialized = JSON.stringify(next)
    if (new TextEncoder().encode(serialized).length > 160 * 1024 || !Option.isSome(decodeBoard(serialized))) {
      notify("This layout is full. Remove a widget or shorten its contents.")
      return false
    }

    pending.current = serialized
    keep(next)
    return true
  }

  const library = useWebWidgets((id) =>
    commit({ tiles: state.tiles.filter((t) => t.template !== id), favorites: state.favorites.filter((f) => f !== id) })
  )
  const native = (key: string) => nativeTemplates.find((n) => "native/" + n.id === key)
  const original = (key: string) => classic.widgets.find((w) => w.id === key)
  const device = (key: string) => library.items.find((w) => w.id === key)
  const kind = (key: string): string => {
    const item = original(key)

    return item?.source === "personal" ? item.widget.kind : key
  }
  const title = (t: Tile) =>
    t.title || original(t.template)?.name || native(t.template)?.name || device(t.template)?.name || "Custom widget"

  function options(key: string) {
    const item = original(key)
    return item?.source === "app" && item.widget.kind === "live" ? item.widget.sizes ?? sizes : sizes
  }

  function allowed(tile: Tile) {
    if (!tile.stack) return options(tile.template)

    const peers = tiles.filter((t) => t.stack === tile.stack)
    return options(tile.template).filter((size) => peers.every((t) => options(t.template).includes(size)))
  }

  function defaults(key: string, id?: string): Tile {
    const item = original(key)
    const builtin = native(key)
    const live = item?.source === "app" && item.widget.kind === "live" ? item.widget : undefined
    const size = builtin?.size ?? live?.sizes?.[0] ??
      (classic.small.has(key) || ["activity", "custom", "clock", "countdown"].includes(kind(key)) ||
          item?.source === "app" && (item.widget.kind === "metric" || item.widget.kind === "text")
        ? "2x1"
        : "2x2")
    const settings = builtin?.defaults ?? Object.fromEntries(live?.settings?.map((s) => [s.id, s.options[0]]) ?? [])
    return { ...createTile(key, size, id), settings }
  }
  const saved = new Map(state.tiles.map((t) => [t.id, t]))
  const primary = classic.widgets.filter((item) => !classic.hidden.has(item.id)).map((item) =>
    saved.get(item.id) ?? defaults(item.id, item.id)
  )
  const copies = state.tiles.filter((t) =>
    t.id !== t.template && (t.template === "custom" || original(t.template) || native(t.template) || device(t.template))
  )
  const tiles = [...primary, ...copies]
  const selectedTile = tiles.find((t) => t.id === selected)

  function update(changes: ReadonlyArray<Tile>) {
    const next = new Map(saved)
    for (const tile of changes) next.set(tile.id, tile)
    return commit({ tiles: [...next.values()] })
  }

  function patch(tile: Tile, change: Partial<Tile>) {
    return update([{ ...tile, ...change }])
  }

  function place(tile: Tile, change: Partial<Tile>) {
    if (state.locked) return
    const moved = 1 + Math.max(0, ...tiles.map((t) => t.moved ?? 0))

    update(
      tiles.filter((t) => t.id === tile.id || tile.stack && t.stack === tile.stack).map((t) => ({
        ...t,
        ...change,
        moved
      }))
    )
  }

  function add(tile: Tile) {
    const originalItem = original(tile.template)
    const hidden = originalItem && classic.hidden.has(originalItem.id)
    const id = hidden ? tile.template : tile.id
    if (!update([{ ...tile, id }])) return false
    if (hidden) classic.toggle(originalItem)
    enable()
    notify(title(tile) + " added")
    return true
  }

  function duplicate(t: Tile) {
    const entry = original(t.template)
    if (entry?.source === "personal") {
      classic.save({ ...entry.widget, id: "personal/" + crypto.randomUUID() })
      return
    }
    add({
      ...t,
      id: crypto.randomUUID(),
      x: undefined,
      y: undefined,
      phoneX: undefined,
      phoneY: undefined,
      stack: undefined
    })
  }

  function remove(tile: Tile) {
    const entry = original(tile.id)
    if (entry?.source === "personal") classic.remove(tile.id)
    else if (entry) classic.toggle(entry)
    if (!commit({ tiles: state.tiles.filter((t) => t.id !== tile.id) })) return
    if (["native/photos", "native/music"].includes(tile.template)) {
      void removeMedia(tile.id).then((exit) => {
        if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
          notify("Could not remove this device’s media.")
        }
      })
    }
    select("")
  }

  function stack(tile: Tile, target: Tile) {
    const id = target.stack ?? crypto.randomUUID()
    const layout = {
      moved: target.moved,
      x: target.x,
      y: target.y,
      phoneX: target.phoneX,
      phoneY: target.phoneY,
      size: target.size,
      stack: id,
      width: target.width,
      height: target.height
    }
    return update([{ ...target, ...layout }, { ...tile, ...layout, rotate: target.rotate }])
  }

  function favorite(key: string) {
    const favorites = new Set(state.favorites)
    if (favorites.has(key)) favorites.delete(key)
    else favorites.add(key)
    commit({ favorites: [...favorites] })
  }
  return {
    state,
    items,
    classic,
    tiles,
    preview,
    show,
    editing,
    setEditing,
    selectedTile,
    removing,
    select,
    message,
    notify,
    draft,
    edit,
    builder,
    build,
    library,
    original,
    native,
    device,
    title,
    kind,
    defaults,
    allowed,
    options,
    commit,
    patch,
    place,
    add,
    duplicate,
    remove,
    stack,
    favorite,
    enable
  }
}

/** @internal */
export type DesktopBoard = ReturnType<typeof useBoard>
