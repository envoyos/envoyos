import { useCallback, useMemo, useRef, useState } from "react"

import { useHaptics } from "@envoyos/tide-ui/haptics"
import { cssBezier } from "@envoyos/tide-ui/lib/motion"
import { TextMorph } from "torph/react"

import { curveReach, Track } from "./foundations-track.tsx"

type Bezier = readonly [number, number, number, number]

const SIZE = 120
const PAD = 14

/** Plots y from -0.4 to 1.4 so overshoot and anticipation stay visible. */
function yOf(y: number): number {
  return PAD + ((1.4 - y) / 1.8) * (SIZE - PAD * 2)
}

function point(x: number, y: number): string {
  return `${(PAD + x * (SIZE - PAD * 2)).toFixed(1)} ${yOf(y).toFixed(1)}`
}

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
  const [copied, setCopied] = useState(false)
  // One reset timer, restarted on each copy, so rapid presses keep "Copied" up until the last one settles.
  const reset = useRef(0)
  const haptic = useHaptics()
  const css = cssBezier(curve)
  const [x1, y1, x2, y2] = curve
  const path = `M ${point(0, 0)} C ${point(x1, y1)}, ${point(x2, y2)}, ${point(1, 1)}`
  const transition = useMemo(
    () => ({ duration, ease: [x1, y1, x2, y2] as [number, number, number, number] }),
    [duration, x1, y1, x2, y2]
  )

  const play = useCallback(() => setRun((value) => value + 1), [])
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(css)
    haptic("selection")
    setCopied(true)
    window.clearTimeout(reset.current)
    reset.current = window.setTimeout(() => setCopied(false), 1200)
  }, [css, haptic])

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-bg p-4 shadow-card">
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
          className="shrink-0 rounded-lg bg-beige"
        >
          <line x1={PAD} x2={SIZE - PAD} y1={yOf(0)} y2={yOf(0)} stroke="var(--color-border-strong)" />
          <line x1={PAD} x2={SIZE - PAD} y1={yOf(1)} y2={yOf(1)} stroke="var(--color-border-strong)" />
          <path
            d={path}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-semibold text-fg">{name}</span>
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
      <button
        type="button"
        onClick={copy}
        className="flex h-9 items-center justify-between rounded-md bg-bg-2 px-3 font-mono text-[12px] text-fg-muted transition-colors hover:text-ink focus-ring"
      >
        <span className="truncate">{css}</span>
        <span className="ml-4 shrink-0 font-sans text-[12px] font-medium">
          <TextMorph>{copied ? "Copied" : "Copy"}</TextMorph>
        </span>
      </button>
    </div>
  )
}
