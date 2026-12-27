/**
 * One mounted card per stack. Clamp pointer gestures to the available grid.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from "@envoyos/ui/context-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowDownRightIcon, ChevronLeftIcon, ChevronRightIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { type PointerEvent, useEffect, useRef, useState } from "react"

import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Rect, Tile } from "../model/board.ts"
import { Surface } from "./Surface.tsx"
import { TileContent } from "./TileContent.tsx"

interface Props {
  board: DesktopBoard
  tiles: Array<Tile>
  rect: Rect
  box: Rect
  unit: number
  /** The height of one row in pixels. Phones use rows shorter than their two wide columns. */
  row: number
  columns: number
  mobile: boolean
  power: boolean
  paused: boolean
  bright: boolean
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))
/** @internal */
export function Stack({ board, tiles, rect, box, unit, row, columns, mobile, paused, power, bright }: Props) {
  const [index, turn] = useState(0)
  const current = index % tiles.length
  const tile = tiles[current]
  const first = tiles[0]
  const name = board.title(tile)
  const node = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const gesture = useRef<{ x: number; y: number; resize: boolean } | null>(null)
  const [target, snap] = useState<Rect>()
  const touch = useRef<{ x: number; y: number } | null>(null)
  const edit = board.editing && !board.state.locked
  const active = inView && !paused && !edit
  const rotation = first.rotate ?? "Manual"
  const counters = board.items.find((item) => item.id === "activity")
  const activity = counters?.source === "system" ? counters.counters?.map((v) => v.value).join(",") : ""
  const previous = useRef(activity)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(node.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!active || power || tiles.length < 2) return
    const advance = () => {
      if (node.current?.matches(":hover, :focus-within") || document.querySelector("[role=\"dialog\"]")) return
      turn((n) => n + 1)
    }
    if (rotation === "Activity" && activity !== previous.current) advance()
    previous.current = activity
    if (rotation !== "Minute" && rotation !== "Hourly") return
    const timer = setInterval(advance, rotation === "Minute" ? 60000 : 3600000)
    return () => clearInterval(timer)
  }, [active, activity, power, rotation, tiles.length])

  function position(x: number, y: number) {
    return mobile ? { phoneX: x, phoneY: y } : { x, y }
  }

  function begin(e: PointerEvent, resize: boolean) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { x: e.clientX, y: e.clientY, resize }
  }

  function move(e: PointerEvent) {
    if (!gesture.current) return
    const dx = Math.round((e.clientX - gesture.current.x) / unit)
    const dy = Math.round((e.clientY - gesture.current.y) / row)
    if (!gesture.current.resize) {
      snap({
        ...rect,
        x: clamp(rect.x + dx, columns - rect.w),
        y: clamp(rect.y + dy, Math.min(512, Math.ceil(window.innerHeight / row) + rect.y))
      })
      return
    }
    const width = 1 + clamp(rect.w + dx - 1, columns - 1)
    const height = 1 + clamp(rect.h + dy - 1, 5)
    const best =
      board.allowed(tile).map((size) => size.split("x").map(Number)).sort(([a, b], [c, d]) =>
        Math.hypot(width - a, height - b) - Math.hypot(width - c, height - d)
      )[0]
    const [w, h] = tiles.every((t) => board.device(t.template)) ? [width, height] : best
    snap({ ...rect, w, h, x: clamp(rect.x, columns - w) })
  }

  function end() {
    if (target && gesture.current) {
      if (gesture.current.resize) {
        const size = board.allowed(tile).find((s) => s === target.w + "x" + target.h)
        board.place(first, {
          size: size ?? tile.size,
          width: size ? undefined : target.w,
          height: size ? undefined : target.h,
          ...position(target.x, target.y)
        })
      } else board.place(first, { ...position(target.x, target.y) })
    }
    gesture.current = null
    snap(undefined)
  }

  function command(value: string) {
    if (value === "configure") board.select(tile.id)
    if (value === "duplicate") board.duplicate(tile)
    if (value === "remove") board.select(tile.id, true)
    if (value === "arrange") board.show("arrange")
    if (value === "split") {
      board.patch(tile, { stack: undefined, x: undefined, y: undefined, phoneX: undefined, phoneY: undefined })
    }
    if (value === "builder") board.build(tile.id)
  }
  return (
    <>
      {target && (
        <div
          className="pointer-events-none absolute z-10 rounded-[22px] border-2 border-white bg-accent-solid/30 shadow-menu"
          style={{
            left: target.x * unit,
            top: target.y * row,
            width: target.w * unit - 14,
            height: target.h * row - 14
          }}
        />
      )}
      <div
        ref={node}
        data-tile={name}
        className="group/tile pointer-events-auto absolute rounded-[22px] transition-shadow duration-150 hover:shadow-[0_7px_22px_#0003,inset_0_0_0_2px_#fff8] has-focus-visible:ring-2 has-focus-visible:ring-accent-solid"
        style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      >
        <ContextMenu onAction={command}>
          <ContextMenuTrigger
            aria-label={name + " options"}
            className="block size-full rounded-[22px]"
            onTouchStart={(e) => {
              const point = e.touches[0]
              touch.current = { x: point.clientX, y: point.clientY }
            }}
            onTouchEnd={(e) => {
              const start = touch.current
              const point = e.changedTouches[0]
              if (!edit && start && Math.abs(point.clientX - start.x) > 56 && Math.abs(point.clientY - start.y) < 36) {
                turn((n) => n + tiles.length + (point.clientX < start.x ? 1 : -1))
              }
              touch.current = null
            }}
          >
            <Surface tile={tile} kind={board.kind(tile.template)} bright={bright} stacked={tiles.length > 1 && !edit}>
              <div className="size-full" inert={edit}>
                <TileContent key={tile.id} board={board} tile={tile} active={active} />
              </div>
            </Surface>
            {edit && (
              <Button
                size="custom"
                variant="unstyled"
                className="absolute! inset-0 touch-none cursor-grab rounded-[22px] border-2 border-dashed border-white/75 shadow-menu hover:bg-accent-solid/10 active:cursor-grabbing active:border-solid active:bg-accent-solid/20"
                aria-label={"Move " + name}
                onPointerDown={(e) => begin(e, false)}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={() => {
                  gesture.current = null
                  snap(undefined)
                }}
                onKeyDown={(e) => {
                  if (!e.key.startsWith("Arrow")) return
                  e.preventDefault()
                  board.place(
                    first,
                    position(
                      clamp(rect.x + Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"), columns - rect.w),
                      clamp(rect.y + Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"), 512)
                    )
                  )
                }}
              />
            )}
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem value="configure">Widget settings…</ContextMenuItem>
            {tile.template === "custom" && <ContextMenuItem value="builder">Edit design…</ContextMenuItem>}
            <ContextMenuItem value="duplicate">Duplicate</ContextMenuItem>
            {tiles.length > 1 && (
              <ContextMenuItem value="split" disabled={board.state.locked}>Remove from stack</ContextMenuItem>
            )}
            <ContextMenuSeparator />
            <ContextMenuItem value="arrange">Edit widgets</ContextMenuItem>
            <ContextMenuItem value="remove">Remove widget…</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        <IconButton
          variant="raised"
          className={"absolute! -top-1 -right-1 z-10 size-6 bg-panel text-fg shadow-card transition-[opacity,scale] duration-150 hover:text-accent active:scale-90 " +
            (board.editing
              ? ""
              : "opacity-0 group-hover/tile:opacity-100 group-focus-within/tile:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100")}
          aria-label={"Configure " + name}
          onClick={() => board.select(tile.id)}
        >
          <SlidersHorizontalIcon size={14} />
        </IconButton>
        {edit && (
          <Button
            size="custom"
            variant="unstyled"
            className="absolute! -right-1 -bottom-1 size-6 touch-none cursor-nwse-resize rounded-full bg-panel text-ink shadow-card"
            aria-label={"Resize " + name}
            onPointerDown={(e) => begin(e, true)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => {
              gesture.current = null
              snap(undefined)
            }}
            onClick={(e) => {
              if (e.detail === 0) board.select(tile.id)
            }}
          >
            <ArrowDownRightIcon size={16} />
          </Button>
        )}
        {tiles.length > 1 && !edit && (
          <div
            role="group"
            aria-label="Widget stack"
            className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-panel/95 text-[11px] tabular-nums shadow-card"
          >
            <IconButton
              className="size-6 rounded-full"
              aria-label="Previous widget"
              onClick={() => turn(index + tiles.length - 1)}
            >
              <ChevronLeftIcon size={13} />
            </IconButton>
            <span className="sr-only" role="status">{name}, {current + 1} of {tiles.length}</span>
            <span aria-hidden className="flex items-center gap-1">
              {tiles.length > 4
                ? (current + 1) + "/" + tiles.length
                : tiles.map((t, i) => (
                  <span
                    key={t.id}
                    className={"h-1.5 rounded-full motion-safe:transition-[width] " +
                      (i === current ? "w-3 bg-accent-solid" : "w-1.5 bg-fg-muted/45")}
                  />
                ))}
            </span>
            <IconButton className="size-6 rounded-full" aria-label="Next widget" onClick={() => turn(index + 1)}>
              <ChevronRightIcon size={13} />
            </IconButton>
          </div>
        )}
      </div>
    </>
  )
}
