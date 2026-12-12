import { Meter, MeterIndicator, MeterTrack } from "@ui-sdk/react/meter"
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react"

import { cn } from "@envoyos/ui/lib/cn"
import { Figure } from "../figure.tsx"

const COUNT = new Intl.NumberFormat("en")

/**
 * A follower goal and how it is going: where the account is against the target, a bar of the way done, the date,
 * the gain needed each day from now, and whether the pace since it was set gets there (an icon and words, never
 * colour alone).
 */
export function GoalProgress({
  current,
  target,
  done,
  by,
  neededPerDay,
  onTrack,
  className
}: {
  readonly current: number | null
  readonly target: number
  /** 0 to 1, `null` while the count is unknown. */
  readonly done: number | null
  /** The date, as people read it: "28 Feb". */
  readonly by: string
  readonly neededPerDay: number | null
  readonly onTrack: boolean | null
  readonly className?: string
}) {
  const percent = done === null ? 0 : Math.round(done * 100)
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[15px] leading-5 text-fg-muted">
          <span className="text-[22px] leading-7 font-semibold tracking-[-0.02em] text-fg">
            {current === null ? "–" : <Figure value={current} compact={false} />}
          </span>{" "}
          of {COUNT.format(target)}
        </span>
        {onTrack === null ? null : (
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[12px] font-semibold",
              onTrack ? "bg-valid-tint text-valid-fg" : "bg-warning-tint text-warning-fg"
            )}
          >
            {onTrack ?
              <CircleCheckIcon aria-hidden="true" className="size-3.5" /> :
              <CircleAlertIcon aria-hidden="true" className="size-3.5" />}
            {onTrack ? "On track" : "Behind"}
          </span>
        )}
      </div>
      <Meter value={percent} aria-label="Goal progress" aria-valuetext={`${percent}% of the way`}>
        <MeterTrack className="relative h-2 overflow-hidden rounded-full bg-bg-3">
          <MeterIndicator className="absolute inset-y-0 start-0 rounded-full bg-chart-1 transition-[width] duration-700 ease-snappy motion-reduce:transition-none" />
        </MeterTrack>
      </Meter>
      <p className="flex flex-wrap justify-between gap-x-3 text-[13px] leading-[18px] text-fg-muted">
        <span>{percent}% of the way, by {by}</span>
        {neededPerDay === null ?
          null :
          (
            <span>
              {neededPerDay === 0 ? "Reached" : `${COUNT.format(Math.ceil(neededPerDay))} a day from here`}
            </span>
          )}
      </p>
    </div>
  )
}
