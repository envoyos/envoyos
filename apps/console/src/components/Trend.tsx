/**
 * A sparkline that names the reading under the pointer.
 * @stability unstable
 * @since 0.0.1
 */
import { Sparkline } from "@envoyos/ui/sparkline"
import { useState } from "react"

/**
 * The line's colour. Errors are warm and stored bytes are blue, so a card reads before its title does.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TrendTone = "accent" | "sky" | "ember" | "leaf"

const tones: Record<TrendTone, string> = {
  accent: "text-accent",
  sky: "text-sky",
  ember: "text-ember",
  leaf: "text-leaf"
}

/**
 * Draws at least two values, oldest first. `describe` gives a value as text and `when` the moment it was read.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Trend({ label, values, describe, when, tone = "accent" }: {
  label: string
  values: ReadonlyArray<number>
  describe: (value: number) => string
  when: (index: number) => string
  tone?: TrendTone
}) {
  const [hover, setHover] = useState<number>()
  const last = values.length - 1
  const point = hover === undefined ? undefined : values[hover]

  return (
    <span
      className="relative block w-full"
      onPointerMove={(event) => {
        const { left, width } = event.currentTarget.getBoundingClientRect()
        setHover(Math.round(Math.max(0, Math.min(1, (event.clientX - left) / width)) * last))
      }}
      onPointerLeave={() => setHover(undefined)}
    >
      <span className="sr-only">
        {label} from {when(0)} to {when(last)}, between {describe(Math.min(...values))} and{" "}
        {describe(Math.max(...values))}
      </span>
      <span aria-hidden="true">
        <Sparkline values={values} className={"h-12 w-full " + tones[tone]} />
      </span>
      {hover !== undefined && point !== undefined && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 h-12 border-l border-icon-muted"
          style={{ left: hover / last * 100 + "%" }}
        >
          <span
            className={"absolute bottom-full z-10 rounded-md bg-popover px-2 py-1 text-xs whitespace-nowrap text-fg shadow-(--shadow-popover) tabular-nums " +
              (hover < values.length / 2 ? "left-0" : "right-0")}
          >
            {describe(point)} at {when(hover)}
          </span>
        </span>
      )}
    </span>
  )
}
