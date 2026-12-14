/**
 * A non-modal workspace panel with device-local sizing and placement.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ActivityIcon,
  CalendarDaysIcon,
  CopyIcon,
  EllipsisIcon,
  FolderIcon,
  LayoutGridIcon,
  MinusIcon,
  MonitorIcon,
  PanelLeftIcon,
  SettingsIcon,
  XIcon
} from "@envoyos/ui/icons"
import { type ReactNode, useLayoutEffect, useRef, useState } from "react"

import { useWindowPlacement } from "../hooks/useWindowPlacement.ts"

interface Props {
  id: string
  title: string
  active: boolean
  children: ReactNode
  position: "bottom" | "left" | "right"
  preview?: boolean
  onFocus: () => void
  onClose: () => void
  onMinimize: () => void
}

const handles = {
  n: "inset-x-2 -top-1 h-2 cursor-ns-resize",
  s: "inset-x-2 -bottom-1 h-2 cursor-ns-resize",
  e: "inset-y-2 -right-1 w-2 cursor-ew-resize",
  w: "inset-y-2 -left-1 w-2 cursor-ew-resize",
  ne: "-top-1 -right-1 size-4 cursor-nesw-resize",
  sw: "-bottom-1 -left-1 size-4 cursor-nesw-resize",
  nw: "-top-1 -left-1 size-4 cursor-nwse-resize",
  se: "-bottom-1 -right-1 size-4 cursor-nwse-resize"
}

const marks: Record<string, typeof SettingsIcon> = {
  settings: SettingsIcon,
  launcher: LayoutGridIcon,
  activity: ActivityIcon,
  calendar: CalendarDaysIcon,
  folder: FolderIcon
}

/**
 * Mount one frame per visible window. The owner decides which frame is active.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DesktopWindow({ id, title, active, children, position, preview, onFocus, onClose, onMinimize }: Props) {
  const frame = useRef<HTMLElement>(null)
  const { stage, layout, bounds, snap, arrange, reset, start, cancel, update, adjust } = useWindowPlacement(
    id,
    preview ?? false
  )
  const [opener] = useState(() => document.activeElement)
  const Mark = marks[id] ?? MonitorIcon

  useLayoutEffect(() => {
    const node = frame.current!
    if (active && !node.contains(document.activeElement)) node.focus({ preventScroll: true })
  }, [active])

  useLayoutEffect(() => {
    const node = frame.current!
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.animate([{ opacity: 0, transform: "translateY(6px) scale(.985)" }, { opacity: 1, transform: "none" }], {
        duration: 155,
        easing: "cubic-bezier(.2,.75,.25,1)"
      })
    }

    return () => {
      if (opener instanceof HTMLElement && opener.isConnected && node.contains(document.activeElement)) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [opener])

  function zoom() {
    arrange(layout === "free" ? "maximized" : "free")
  }

  const space = {
    bottom: "sm:inset-x-2 sm:bottom-20",
    left: "sm:left-20 sm:bottom-2 sm:right-2",
    right: "sm:right-20 sm:bottom-2 sm:left-2"
  }

  return (
    <div
      ref={stage}
      className={"pointer-events-none absolute inset-0 sm:top-11 " + space[position] + (active ? " z-30" : " z-20")}
    >
      {snap && (
        <div
          aria-hidden="true"
          className="absolute rounded-xl border-2 border-accent bg-accent-solid/15"
          style={snap}
        />
      )}
      <section
        ref={frame}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        className={"panel-surface pointer-events-auto absolute flex flex-col bg-panel text-[13px] text-fg outline-none max-sm:inset-0! max-sm:h-full! max-sm:w-full! sm:rounded-xl " +
          (active ? "shadow-overlay" : "shadow-card")}
        style={bounds}
        onFocusCapture={() => {
          if (!active) onFocus()
        }}
        onPointerDownCapture={() => {
          if (!active) onFocus()
        }}
        onPointerMove={(event) => update(event, false)}
        onPointerUp={(event) => update(event, true)}
        onLostPointerCapture={cancel}
        onKeyDown={(event) => {
          if (!active || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return

          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault()
            onClose()
            return
          }

          if (event.target !== event.currentTarget || layout !== "free" || !event.key.startsWith("Arrow")) return

          event.preventDefault()
          const x = event.key === "ArrowLeft" ? -16 : event.key === "ArrowRight" ? 16 : 0
          const y = event.key === "ArrowUp" ? -16 : event.key === "ArrowDown" ? 16 : 0
          adjust(event.shiftKey ? "se" : "move", x, y)
        }}
      >
        <header className="flex shrink-0 select-none items-center border-b border-hairline pl-4 pr-2 max-sm:pt-[env(safe-area-inset-top)]">
          <div
            className="flex h-11 min-w-0 flex-1 items-center gap-2 sm:touch-none sm:cursor-move"
            onDoubleClick={zoom}
            onPointerDown={(event) => start(event, "move")}
          >
            <Mark size={16} className={active ? "text-fg" : "text-fg-muted"} />
            <h2 className="truncate font-medium">{title}</h2>
          </div>
          <div className="hidden items-center sm:flex">
            <DropdownMenu>
              <DropdownMenuTrigger
                bare
                aria-label="Window layout"
                title="Window layout"
                className="grid size-7 place-items-center rounded-md text-fg-muted hover:bg-hover data-open:bg-selected"
              >
                <EllipsisIcon size={16} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem icon={<PanelLeftIcon />} onSelect={() => arrange("left")}>
                  Tile left
                </DropdownMenuItem>
                <DropdownMenuItem icon={<PanelLeftIcon className="rotate-180" />} onSelect={() => arrange("right")}>
                  Tile right
                </DropdownMenuItem>
                <DropdownMenuItem icon={<MonitorIcon />} onSelect={() => arrange("maximized")}>
                  Maximize
                </DropdownMenuItem>
                <DropdownMenuItem icon={<CopyIcon />} onSelect={() => arrange("free")}>Restore size</DropdownMenuItem>
                <DropdownMenuItem onSelect={reset}>Reset position</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <span className="mx-1 h-4 w-px bg-hairline" />
          </div>
          <IconButton aria-label="Minimize window" onClick={onMinimize} className="max-sm:size-10">
            <MinusIcon size={15} />
          </IconButton>
          <IconButton
            aria-label={layout === "free" ? "Maximize window" : "Restore window"}
            onClick={zoom}
            className="max-sm:hidden"
          >
            {layout === "free"
              ? (
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
                  <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" fill="none" />
                </svg>
              )
              : <CopyIcon size={15} />}
          </IconButton>
          <IconButton
            aria-label="Close window"
            onClick={onClose}
            className="max-sm:size-10 hover:bg-danger-tint hover:text-danger"
          >
            <XIcon size={15} />
          </IconButton>
        </header>

        <div className="min-h-0 flex-1 overflow-auto overscroll-contain max-sm:pb-[env(safe-area-inset-bottom)] sm:rounded-b-xl">
          {children}
        </div>
        {layout === "free" &&
          Object.entries(handles).map(([edge, classes]) => (
            <div
              key={edge}
              aria-hidden="true"
              className={"absolute touch-none max-sm:hidden " + classes}
              onPointerDown={(event) => start(event, edge)}
            />
          ))}
      </section>
    </div>
  )
}
