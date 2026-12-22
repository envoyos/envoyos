/**
 * A list the user reorders by dragging or with the keyboard.
 * @stability unstable
 * @since 0.0.1
 */
import { Reorder, useDragControls, useReducedMotion } from "motion/react"
import { type ReactNode, useId, useState } from "react"

import { useUiLabels } from "./labels.tsx"

interface ListProps {
  readonly label: string
  readonly values: ReadonlyArray<string>
  readonly change: (order: Array<string>) => void
  readonly name: (value: string) => string
  readonly children: (value: string, handle: ReactNode) => ReactNode
}

function Row({ value, label, hint, move, children }: {
  readonly value: string
  readonly label: string
  readonly hint: string
  readonly move: (delta: number) => void
  readonly children: ListProps["children"]
}) {
  const controls = useDragControls()
  const reduced = useReducedMotion()
  const labels = useUiLabels()

  const handle = (
    <button
      type="button"
      aria-label={labels.reorder?.(label) ?? "Reorder " + label}
      aria-describedby={hint}
      className="focus-ring grid h-8 w-6 shrink-0 touch-none cursor-grab! place-items-center rounded-md text-icon-muted hover:bg-hover hover:text-fg active:cursor-grabbing!"
      onPointerDown={(event) => controls.start(event)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return

        event.preventDefault()
        event.stopPropagation()
        move(event.key === "ArrowUp" ? -1 : 1)
      }}
    >
      <svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16" fill="currentColor">
        {[3, 8, 13].map((y) => (
          <g key={y}>
            <circle cx="4.5" cy={y} r="1.3" />
            <circle cx="9.5" cy={y} r="1.3" />
          </g>
        ))}
      </svg>
    </button>
  )

  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      transition={reduced ? { duration: 0 } : { duration: 0.15 }}
      className="relative rounded-md bg-inherit focus-within:bg-hover"
      whileDrag={{ zIndex: 1 }}
    >
      {children(value, handle)}
    </Reorder.Item>
  )
}

/**
 * Limit dragging to the handle so controls inside a row stay interactive.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReorderList({ label, values, change, name, children }: ListProps) {
  const labels = useUiLabels()
  const [announcement, announce] = useState("")
  const hint = useId()

  return (
    <>
      {/* Motion reads the order and never writes to it. */}
      <Reorder.Group axis="y" aria-label={label} values={values as Array<string>} onReorder={change}>
        {values.map((value, index) => (
          <Row
            key={value}
            value={value}
            label={name(value)}
            hint={hint}
            move={(delta) => {
              const target = index + delta
              if (target < 0 || target >= values.length) return

              const next = values.slice()
              next.splice(index, 1)
              next.splice(target, 0, value)
              change(next)

              const moved = name(value)
              const position = target + 1
              announce(
                labels.moved?.(moved, position, values.length) ??
                  moved + " moved to " + position + " of " + values.length
              )
            }}
          >
            {children}
          </Row>
        ))}
      </Reorder.Group>
      {/* Hidden from reading order; aria-describedby still reads it on each handle. */}
      <span id={hint} hidden>{labels.reorderHint ?? "Drag or use the up and down arrow keys."}</span>
      <span role="status" className="sr-only">{announcement}</span>
    </>
  )
}
