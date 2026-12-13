import { Reorder, useDragControls, useReducedMotion } from "motion/react"
import { type ReactNode, useState } from "react"

interface ListProps {
  label: string
  values: Array<string>
  change: (order: Array<string>) => void
  name: (value: string) => string
  children: (value: string, handle: ReactNode) => ReactNode
}

function Row({ value, label, move, children }: {
  value: string
  label: string
  move: (delta: number) => void
  children: ListProps["children"]
}) {
  const controls = useDragControls()
  const reduced = useReducedMotion()
  const handle = (
    <button
      type="button"
      aria-label={"Reorder " + label}
      aria-description="Drag or use the up and down arrow keys."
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

/** Limit dragging to the handle so controls inside a row stay interactive. */
export function ReorderList({ label, values, change, name, children }: ListProps) {
  const [announcement, announce] = useState("")
  return (
    <>
      <Reorder.Group axis="y" aria-label={label} values={values} onReorder={change}>
        {values.map((value, index) => (
          <Row
            key={value}
            value={value}
            label={name(value)}
            move={(delta) => {
              const target = index + delta
              if (target < 0 || target >= values.length) return
              const next = values.slice()
              next.splice(index, 1)
              next.splice(target, 0, value)
              change(next)
              announce(name(value) + " moved to " + (target + 1) + " of " + values.length)
            }}
          >
            {children}
          </Row>
        ))}
      </Reorder.Group>
      <span role="status" className="sr-only">{announcement}</span>
    </>
  )
}
