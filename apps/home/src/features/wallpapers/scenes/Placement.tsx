/**
 * A movable mask on the preview. All four dimensions also have keyboard controls.
 * @stability unstable
 * @since 0.0.1
 */
import { type PointerEvent, useRef } from "react"

import type { Layer } from "./Presets.tsx"

const handles = {
  nw: "left-0 top-0 cursor-nwse-resize",
  ne: "right-0 top-0 cursor-nesw-resize",
  sw: "bottom-0 left-0 cursor-nesw-resize",
  se: "bottom-0 right-0 cursor-nwse-resize"
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max))
}

/** @internal */
export function Placement({ layer, set }: { layer: Layer; set: (next: Layer) => void }) {
  const drag = useRef<(event: PointerEvent<HTMLDivElement>) => void>(null)

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return

    const { width, height } = event.currentTarget.getBoundingClientRect()
    const handle = (event.target as HTMLElement).dataset.handle
    const { x, y } = layer
    const right = x + layer.width
    const bottom = y + layer.height

    event.currentTarget.setPointerCapture(event.pointerId)

    drag.current = (next) => {
      const dx = Math.round(100 * (next.clientX - event.clientX) / width)
      const dy = Math.round(100 * (next.clientY - event.clientY) / height)

      if (!handle) {
        set({ ...layer, x: clamp(x + dx, 0, 100 - layer.width), y: clamp(y + dy, 0, 100 - layer.height) })
        return
      }

      const left = handle.endsWith("w") ? clamp(x + dx, 0, right - 1) : x
      const top = handle.startsWith("n") ? clamp(y + dy, 0, bottom - 1) : y

      set({
        ...layer,
        x: left,
        y: top,
        width: (handle.endsWith("e") ? clamp(right + dx, x + 1, 100) : right) - left,
        height: (handle.startsWith("s") ? clamp(bottom + dy, y + 1, 100) : bottom) - top
      })
    }
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 touch-none"
      aria-hidden
      onPointerDown={start}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          drag.current?.(event)
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null
      }}
    >
      <div
        className="pointer-events-auto absolute cursor-move"
        style={{ left: layer.x + "%", top: layer.y + "%", width: layer.width + "%", height: layer.height + "%" }}
      >
        <div
          data-mask={layer.mask}
          className="absolute inset-0 border border-white shadow-md ring-1 ring-black/30 data-[mask=ellipse]:rounded-[50%]"
        />
        {Object.entries(handles).map(([corner, position]) => (
          <div
            key={corner}
            data-handle={corner}
            className={"absolute -m-2 grid size-4 place-items-center rounded-full bg-white shadow-md ring-1 ring-black/20 " +
              position}
          />
        ))}
      </div>
    </div>
  )
}
