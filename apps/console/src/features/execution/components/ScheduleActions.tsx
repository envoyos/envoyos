/**
 * Pause, resume and run-now controls for one schedule.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { Exit } from "effect"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { pauseSchedule, resumeSchedule, triggerSchedule } from "../atoms/schedules.ts"
import type { Schedule } from "../model/schedule.ts"
import { scheduleActions } from "../model/scheduleActions.ts"

/**
 * The schedule's available actions. Each one runs at once, since pausing is undone by resuming and only a job that is
 * safe to repeat can run on demand. A failure shows under the buttons.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleActions({ schedule }: { schedule: Schedule }) {
  const { notify } = useScreen()
  const pause = useWrite(pauseSchedule(schedule.id))
  const resume = useWrite(resumeSchedule(schedule.id))
  const trigger = useWrite(triggerSchedule(schedule.id))
  const busy = pause.pending || resume.pending || trigger.pending
  const change = schedule.paused ? resume : pause
  const name = schedule.paused ? "resume" : "pause"
  const failure = pause.message() ?? resume.message() ?? trigger.message()

  const receive = (receipt: string) => (exit: Exit.Exit<unknown, unknown>) => {
    if (Exit.isSuccess(exit)) notify(receipt)
  }
  const reset = () => [pause, resume, trigger].forEach((write) => write.reset())

  return (
    <div className="grid justify-items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {scheduleActions[name].available(schedule) && (
          <Button
            variant={schedule.paused ? "primary" : "secondary"}
            loading={change.pending}
            disabled={busy}
            onClick={() => {
              reset()
              void change.submit({ revision: schedule.revision }).then(receive(scheduleActions[name].receipt))
            }}
          >
            {schedule.paused ? <PlayIcon /> : <PauseIcon />}
            {scheduleActions[name].label}
          </Button>
        )}
        {scheduleActions.trigger.available(schedule) && (
          <Button
            loading={trigger.pending}
            disabled={busy}
            onClick={() => {
              reset()
              void trigger.submit({ key: crypto.randomUUID() }).then(receive(scheduleActions.trigger.receipt))
            }}
          >
            <PlayIcon />
            {scheduleActions.trigger.label}
          </Button>
        )}
      </div>
      {failure && <p role="alert" className="text-xs text-danger-fg">{failure}</p>}
    </div>
  )
}
