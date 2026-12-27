/**
 * One bar split into coloured parts, with a legend that names each part.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

/**
 * One coloured part of the bar.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Share {
  readonly key: string
  readonly name: ReactNode
  /** The amount as the page shows it. */
  readonly value: string
  readonly amount: number
  /** The background class of its colour. */
  readonly color: string
}

/**
 * The parts in order, each as wide as its share of the total. `legend` defaults to the same parts. Pass it to name
 * several small parts together.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ShareBar({ label, parts, legend = parts }: {
  /** Names the legend for screen readers. */
  label: string
  parts: ReadonlyArray<Share>
  legend?: ReadonlyArray<Share>
}) {
  const total = parts.reduce((sum, part) => sum + part.amount, 0)

  return (
    <div className="grid gap-4">
      <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-field-2">
        {parts.map((part) =>
          part.amount > 0 && (
            <span
              key={part.key}
              className={"min-w-0.5 " + part.color}
              style={{ width: 100 * part.amount / total + "%" }}
            />
          )
        )}
      </div>
      {legend.length > 0 && (
        <ul aria-label={label} className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs leading-5">
          {legend.map((part) => (
            <li key={part.key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={"size-2 rounded-full " + part.color} />
              <span className="text-fg">{part.name}</span>
              <span className="text-fg-muted tabular-nums">{part.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
