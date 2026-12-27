/**
 * The shortcut grid and widget grid share the same scroll surface on wide desktops.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CheckIcon, LockIcon, PlusIcon, UnlockIcon } from "@envoyos/ui/icons"
import { useMediaQuery } from "@envoyos/ui/media-query"
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react"

import type { DesktopBoard } from "../hooks/useBoard.ts"
import { arrange, groups, type Rect } from "../model/board.ts"
import { Stack } from "./Stack.tsx"
import { useBackdrop } from "./Surface.tsx"

interface Props {
  board: DesktopBoard
  children: (reserved: Array<Rect>) => ReactNode
  visible: boolean
  covered: boolean
  thumbnail: string
  power: boolean
}

/** @internal */
export function DesktopGrid({ board, children, visible, covered, thumbnail, power }: Props) {
  const node = useRef<HTMLDivElement>(null)
  const [{ width, room }, measured] = useState({ width: 0, room: 0 })
  const mobile = useMediaQuery("(max-width: 767px)")
  const [hidden, hide] = useState(document.hidden)
  const backdrop = useBackdrop(thumbnail)
  useLayoutEffect(() => {
    const element = node.current!
    const measure = () => measured({ width: element.clientWidth, room: element.parentElement?.clientHeight ?? 0 })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    const visibility = () => hide(document.hidden)
    document.addEventListener("visibilitychange", visibility)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", visibility)
    }
  }, [])
  const { editing, setEditing } = board
  useEffect(() => {
    if (!editing) return
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEditing(false)
    }
    document.addEventListener("keydown", exit)
    return () => document.removeEventListener("keydown", exit)
  }, [editing, setEditing])
  const columns = Math.max(2, Math.floor((width + 14) / 140))
  const unit = (width + 14) / columns
  const row = mobile ? Math.min(unit, 140) : unit
  const stacks = visible ? groups(board.tiles) : []
  const positions = arrange(stacks, columns, mobile, Math.floor((room - 2) / unit))
  const reserved = stacks.map(([first]) => positions.get(first.id)!).map(({ x, y, w, h }) => ({
    x: x * unit,
    y: y * row,
    w: w * unit - 14,
    h: h * row - 14
  }))
  const height = Math.max(0, ...reserved.map((r) => r.y + r.h))
  return (
    <>
      <div className="relative -m-2 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2 [scrollbar-width:none]">
        <div
          ref={node}
          className="relative flex min-h-full flex-col"
          style={{ minHeight: mobile ? undefined : "max(100%, " + height + "px)" }}
        >
          {children(mobile ? [] : reserved)}
          {visible && width > 0 && (
            <section
              aria-label="Widgets"
              className="pointer-events-none absolute inset-0 max-md:relative max-md:order-first max-md:mb-4"
              style={{ minHeight: height }}
            >
              {editing && !board.state.locked && (
                <div
                  className="absolute inset-0 rounded-[20px] bg-black/10"
                  style={{
                    backgroundImage: "radial-gradient(white 1.5px, transparent 2px)",
                    backgroundSize: unit + "px " + row + "px"
                  }}
                />
              )}
              {stacks.map((tiles, index) => {
                const rect = positions.get(tiles[0].id)!
                const box = reserved[index]
                return (
                  <Stack
                    key={tiles[0].stack ?? tiles[0].id}
                    {...{ tiles, board, rect, box, unit, row, columns, mobile, power }}
                    paused={hidden || covered}
                    bright={backdrop((box.x + box.w / 2) / width, (box.y + box.h / 2) / window.innerHeight)}
                  />
                )
              })}
            </section>
          )}
        </div>
      </div>
      {editing && (
        <div className="absolute bottom-3 max-md:bottom-12 left-1/2 z-10 flex max-w-full -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-hairline bg-panel p-1.5 shadow-menu">
          <Button size="sm" variant="ghost" onClick={() => board.show("gallery")}>
            <PlusIcon size={14} />Add widgets
          </Button>
          <Button size="sm" variant="ghost" onClick={() => board.commit({ locked: !board.state.locked })}>
            {board.state.locked ? <UnlockIcon size={14} /> : <LockIcon size={14} />}
            {board.state.locked ? "Unlock" : "Lock layout"}
          </Button>
          <Button size="sm" onClick={() => setEditing(false)}>
            <CheckIcon size={14} />Done
          </Button>
        </div>
      )}
    </>
  )
}
