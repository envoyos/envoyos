/**
 * The focus timer. Only a press or the owner's settings write preferences; the running clock does not.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { PauseIcon, PlayIcon, RotateCcwIcon, TimerIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"

import { Ring } from "../components/Ring.tsx"
import { column, WidgetHead } from "../components/WidgetParts.tsx"
import { bounded, type NativeProps, useClock } from "./types.ts"

const digits = (value: number) => String(Math.floor(value)).padStart(2, "0")

/** @internal */
export function Focus({ settings, save, active, sample }: NativeProps) {
  const rest = settings.phase === "rest"
  const total = Math.round(60 * (rest ? bounded(settings.rest, 1, 60, 5) : bounded(settings.minutes, 1, 180, 25)))
  const end = Number(settings.end) || 0
  const now = useClock(Boolean(end) && active && !sample, 1000, end)
  const left = end
    ? Math.max(0, Math.min(total, Math.ceil((end - now.getTime()) / 1000)))
    : bounded(settings.left, 0, total, total)
  const next = rest ? "Focus" : "Break"
  const share = 1 - left / total

  function change() {
    if (left === 0) save({ ...settings, phase: rest ? "focus" : "rest", left: "", end: "" })
    else if (end) save({ ...settings, end: "", left: String(left) })
    else save({ ...settings, end: String(Date.now() + left * 1000) })
  }

  return (
    <div className={column}>
      <span role="status">
        <WidgetHead
          icon={TimerIcon}
          tone={rest ? "text-teal-500" : "text-orange-500"}
          title={left === 0 ? "Time’s up" : rest ? "Break" : "Focus"}
        >
          {!end && left > 0 && left < total && <span className="font-normal opacity-75 narrow:hidden">Paused</span>}
        </WidgetHead>
      </span>
      <div className="flex flex-wrap items-center justify-between gap-1.5 tall:flex-1 tall:flex-col tall:flex-nowrap tall:justify-evenly">
        <Ring share={share} tone={rest ? "stroke-teal-500" : "stroke-orange-500"}>
          <time className="text-[clamp(28px,34cqmin,120px)] leading-none font-medium tracking-[-.045em] tabular-nums tall:text-[clamp(40px,18cqmin,84px)]">
            {digits(left / 60)}:{digits(left % 60)}
          </time>
        </Ring>
        <span className="flex items-center gap-1">
          <Button
            size={left ? "icon" : "sm"}
            variant="primary"
            shape="pill"
            aria-label={!left ? next : end ? "Pause timer" : "Start timer"}
            onClick={change}
          >
            {!left ? next : end ? <PauseIcon /> : <PlayIcon className="translate-x-px fill-current" />}
          </Button>
          {(share > 0 || end > 0) && (
            <IconButton
              className="text-current"
              aria-label="Reset timer"
              onClick={() => save({ ...settings, end: "", left: "" })}
            >
              <RotateCcwIcon size={14} />
            </IconButton>
          )}
        </span>
      </div>
      <Progress size="sm" className="narrow:sr-only tall:sr-only" value={100 * share} aria-label="Time elapsed" />
    </div>
  )
}
