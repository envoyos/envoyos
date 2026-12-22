/**
 * A card that plots a cubic-bézier easing curve and plays it on a track.
 * @stability unstable
 * @since 0.0.1
 */
import { CopyButton } from "@envoyos/ui/copy-button"
import { cssBezier } from "@envoyos/ui/lib/motion"
import { useCallback, useMemo, useState } from "react"

import { curveReach, Track } from "./foundations-track.tsx"

type Bezier = readonly [number, number, number, number]

const SIZE = 84
const PAD = 8

/** Plots y from -0.4 to 1.4 so overshoot and anticipation stay visible. */
function yOf(y: number): number {
  return PAD + ((1.4 - y) / 1.8) * (SIZE - PAD * 2)
}

function point(x: number, y: number): string {
  return `${(PAD + x * (SIZE - PAD * 2)).toFixed(1)} ${yOf(y).toFixed(1)}`
}

/**
 * Plots an easing curve, plays it over `duration` on a track and copies its CSS value.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CurveCard({
  name,
  curve,
  duration,
  use
}: {
  readonly name: string
  readonly curve: Bezier
  readonly duration: number
  readonly use: string
}) {
  const [run, setRun] = useState(0)
  const css = cssBezier(curve)
  const [x1, y1, x2, y2] = curve
  const path = `M ${point(0, 0)} C ${point(x1, y1)}, ${point(x2, y2)}, ${point(1, 1)}`
  const transition = useMemo(
    () => ({ duration, ease: [x1, y1, x2, y2] as [number, number, number, number] }),
    [duration, x1, y1, x2, y2]
  )

  const play = useCallback(() => setRun((value) => value + 1), [])

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-hairline bg-bg p-4">
      <button
        type="button"
        onClick={play}
        aria-label={`Play ${name}`}
        className="group flex items-center gap-4 rounded-xl text-left focus-ring"
      >
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          aria-hidden="true"
          className="shrink-0 rounded-md bg-bg-2"
        >
          <line x1={PAD} x2={SIZE - PAD} y1={yOf(0)} y2={yOf(0)} stroke="var(--color-border-strong)" />
          <line x1={PAD} x2={SIZE - PAD} y1={yOf(1)} y2={yOf(1)} stroke="var(--color-border-strong)" />
          <path
            d={path}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[13px] font-medium text-fg">{name}</span>
          <span className="text-[13px] text-fg-muted text-pretty">{use}</span>
          <span className="font-mono text-[11px] text-fg-subtle">{duration * 1000}ms</span>
        </div>
      </button>
      {/* Remounted per press, so every press replays the curve from the start. */}
      <Track
        key={run}
        on={run > 0}
        replay={run > 0}
        transition={transition}
        {...curveReach(curve)}
        className="bg-field"
        ballClassName="bg-ink"
      />
      <div className="flex h-8 items-center justify-between gap-4 rounded-md bg-bg-2 ps-3 pe-1 font-mono text-[12px] text-fg-muted">
        <span className="truncate">{css}</span>
        <CopyButton value={css} label="Copy" size="xs" aria-label={`Copy ${name} curve`} />
      </div>
    </div>
  )
}
