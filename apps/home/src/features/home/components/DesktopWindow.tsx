import { Glass } from "@envoyos/glass-ui"
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { Panel } from "./DesktopMenu.tsx"
import { useWindows } from "./Workspace.tsx"

type Layout = "normal" | "fill" | "left" | "right"
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches

function dockTransform(node: HTMLElement, title: string) {
  const bounds = node.getBoundingClientRect()
  const target = document.querySelector(".dock-slot[data-panel=\"" + title + "\"]")?.getBoundingClientRect()
  const x = (target ? target.x + target.width / 2 : innerWidth / 2) - bounds.x - bounds.width / 2
  const y = (target ? target.y + target.height / 2 : innerHeight) - bounds.y - bounds.height / 2
  return "translate(" + x + "px," + y + "px) scale(.095,.08)"
}

/** @internal */
export function DesktopWindow(
  { title, close, minimize, children }: { title: Panel; close: () => void; minimize: () => void; children: ReactNode }
) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const before = useRef<DOMRect | null>(null)
  const [layout, setLayout] = useState<Layout>("normal")
  const [position, move] = useState({ x: 0, y: 0 })
  const { front, order, hidden, show, restoring } = useWindows()
  const asleep = hidden.includes(title)
  const active = front === title
  const large = layout !== "normal"
  const [tiling, setTiling] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  function cancelMenu() {
    clearTimeout(timer.current)
    setTiling(false)
  }
  function arrange(next: Layout) {
    frame.current?.focus({ preventScroll: true })
    cancelMenu()
    if (next === layout) return
    before.current = frame.current?.getBoundingClientRect() ?? null
    setLayout(next)
  }
  function finish(hide: boolean) {
    const node = frame.current
    const done = () => {
      if (active) document.querySelector<HTMLElement>(".dock-slot[data-panel=\"" + title + "\"]")?.focus()
      if (hide) minimize()
      else close()
    }
    if (!node || reduce()) return done()
    node.getAnimations().forEach((animation) => animation.cancel())
    const exit = node.animate([
      { opacity: 1, transform: "none" },
      { opacity: hide ? .35 : 0, transform: hide ? dockTransform(node, title) : "scale(.965)" }
    ], { duration: hide ? 270 : 118, easing: hide ? "cubic-bezier(.42,0,.54,1)" : "ease-out" })
    exit.onfinish = done
  }

  useLayoutEffect(() => {
    const node = frame.current
    if (asleep || !node || reduce()) return
    const restore = restoring === title
    node.animate([
      { opacity: restore ? .5 : 0, transform: restore ? dockTransform(node, title) : "scale(.95)" },
      { opacity: 1, transform: "none" }
    ], { duration: restore ? 265 : 155, easing: "cubic-bezier(.16,.78,.28,1)" })
  }, [asleep, title])
  useLayoutEffect(() => {
    const node = frame.current
    if (!before.current || !node) return
    const prev = before.current
    before.current = null
    const next = node.getBoundingClientRect()
    if (reduce() || !next.width) return
    const dx = prev.left - next.left + (prev.width - next.width) / 2
    const dy = prev.top - next.top + (prev.height - next.height) / 2
    node.animate([
      {
        transform: "translate(" + dx + "px," + dy + "px) scale(" + prev.width / next.width + "," +
          prev.height / next.height + ")"
      },
      { transform: "none" }
    ], { duration: 265, easing: "cubic-bezier(.22,.76,.25,1)" })
  }, [layout])
  useLayoutEffect(() => {
    if (!active) {
      cancelMenu()
      return
    }
    const node = frame.current
    if (!node?.contains(document.activeElement)) node?.focus({ preventScroll: true })
    return () => {
      clearTimeout(timer.current)
    }
  }, [active])
  useEffect(() => {
    const reset = () => move({ x: 0, y: 0 })
    window.addEventListener("resize", reset)
    return () => window.removeEventListener("resize", reset)
  }, [])
  return (
    <div className="desk-stage" hidden={asleep} style={{ zIndex: order.indexOf(title) + 1 }}>
      <div
        role="dialog"
        aria-label={title}
        ref={frame}
        tabIndex={-1}
        className="desk-frame"
        data-layout={layout}
        data-active={active}
        onPointerDownCapture={() => {
          if (!active) show(title)
        }}
        onFocusCapture={() => {
          if (!active) show(title)
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && tiling) {
            event.preventDefault()
            cancelMenu()
          }
        }}
        style={large ? undefined : { translate: position.x + "px " + position.y + "px" }}
      >
        <Glass
          aria-hidden
          style={{ position: "absolute", inset: 0, zIndex: -1 }}
          tint="var(--window-tint)"
          fallback="var(--color-popover)"
          blur={26}
          radius={18}
          bevel={6}
        />
        <header
          className="desk-title"
          onPointerDown={(event) => {
            if (large || event.button !== 0 || event.target !== event.currentTarget) return
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { x: event.clientX - position.x, y: event.clientY - position.y }
          }}
          onPointerMove={(event) => {
            if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            const node = frame.current
            if (!node?.parentElement) return
            const dx = (node.parentElement.clientWidth - node.offsetWidth) / 2
            const dy = (node.parentElement.clientHeight - node.offsetHeight) / 2
            move({
              x: Math.max(-dx, Math.min(dx, event.clientX - drag.current.x)),
              y: Math.max(-dy, Math.min(dy, event.clientY - drag.current.y))
            })
          }}
          onLostPointerCapture={() => drag.current = null}
          onDoubleClick={(event) => {
            if (event.target === event.currentTarget) arrange(large ? "normal" : "fill")
          }}
        >
          <div className="traffic" onPointerLeave={cancelMenu}>
            <button aria-label="Close window" onClick={() => finish(false)}>
              <span>×</span>
            </button>
            <button aria-label="Minimize window" onClick={() => finish(true)}>
              <span>−</span>
            </button>
            <button
              aria-label={large ? "Restore size" : "Zoom window"}
              aria-expanded={tiling}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") timer.current = window.setTimeout(() => setTiling(true), 460)
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") setTiling(true)
              }}
              onClick={() => arrange(large ? "normal" : "fill")}
            >
              <span>⤢</span>
            </button>
            {tiling && active && (
              <Glass
                className="tile-picker"
                style={{ position: "absolute" }}
                tint="var(--menu-tint)"
                radius={14}
                fallback="var(--color-popover)"
              >
                {(["left", "right", "fill", "normal"] as const).map((side) => (
                  <button key={side} onClick={() => arrange(side)}>
                    {side === "normal"
                      ? "Restore"
                      : side === "fill"
                      ? "Fill"
                      : side === "left"
                      ? "Tile left"
                      : "Tile right"}
                  </button>
                ))}
              </Glass>
            )}
          </div>
          {title}
        </header>
        <div className="desk-content min-h-0 flex-1 overflow-auto overscroll-contain px-5 pb-5 pt-2">{children}</div>
      </div>
    </div>
  )
}
