/**
 * Keep the title bar reachable when dragging or rotating the display.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { type ReactNode, useEffect, useRef, useState } from "react"

/** @internal */
export function DesktopWindow(
  { title, close, minimize, children }: { title: string; close: () => void; minimize: () => void; children: ReactNode }
) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [large, zoom] = useState(false)
  const [position, move] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const last = document.activeElement
    frame.current?.focus({ preventScroll: true })
    const reset = () => move({ x: 0, y: 0 })

    window.addEventListener("resize", reset)

    return () => {
      window.removeEventListener("resize", reset)
      if (last instanceof HTMLElement && last.isConnected) last.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className="desk-stage">
      <div
        role="dialog"
        aria-label={title}
        ref={frame}
        tabIndex={-1}
        data-large={large}
        className="desk-frame"
        style={large ? undefined : { translate: position.x + "px " + position.y + "px" }}
      >
        <Glass
          aria-hidden
          style={{ position: "absolute", inset: 0, zIndex: -1 }}
          tint="color-mix(in srgb,var(--color-popover) 75%,transparent)"
          fallback="var(--color-popover)"
          blur={22}
          radius={26}
        />
        <header
          className="desk-title"
          onPointerDown={(event) => {
            if (large || event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) {
              return
            }
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { x: event.clientX - position.x, y: event.clientY - position.y }
          }}
          onPointerMove={(event) => {
            if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            const panel = frame.current
            if (!panel?.parentElement) return

            const dx = (panel.parentElement.clientWidth - panel.offsetWidth) / 2
            const dy = (panel.parentElement.clientHeight - panel.offsetHeight) / 2

            move({
              x: Math.max(-dx, Math.min(dx, event.clientX - drag.current.x)),
              y: Math.max(-dy, Math.min(dy, event.clientY - drag.current.y))
            })
          }}
          onLostPointerCapture={() => drag.current = null}
          onDoubleClick={(event) => {
            if (event.target === event.currentTarget) zoom(!large)
          }}
        >
          <div className="traffic">
            <button aria-label="Close window" onClick={close}>
              <span>×</span>
            </button>
            <button aria-label="Minimize window" onClick={minimize}>
              <span>−</span>
            </button>
            <button aria-label={large ? "Restore size" : "Zoom window"} onClick={() => zoom(!large)}>
              <span>+</span>
            </button>
          </div>
          {title}
        </header>
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-5">{children}</div>
      </div>
    </div>
  )
}
