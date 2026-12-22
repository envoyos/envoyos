/**
 * Pause, resume and run-now controls for one schedule.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { recordName } from "../../../lib/displayRecord.ts"
import { pauseSchedule, resumeSchedule, triggerSchedule } from "../atoms/schedules.ts"
import type { Schedule } from "../model/schedule.ts"
import { scheduleActions } from "../model/scheduleActions.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

/**
 * The schedule's available actions as buttons, each confirmed before it writes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleActions({ schedule }: { schedule: Schedule }) {
  const { notify } = useScreen()
  const writes = {
    pause: useWrite(pauseSchedule(schedule.id)),
    resume: useWrite(resumeSchedule(schedule.id)),
    trigger: useWrite(triggerSchedule(schedule.id))
  }
  const [confirming, confirm] = useState<keyof typeof scheduleActions>()
  // A new key per confirmation, kept across retries of the same request.
  const [key, setKey] = useState("")
  const available = (["pause", "resume", "trigger"] as const).filter((name) =>
    scheduleActions[name].available(schedule)
  )
  const close = () => confirm(undefined)
  const done = (name: keyof typeof scheduleActions) => () => {
    close()
    notify(scheduleActions[name].receipt)
  }
  const body = <p>{recordName("schedules", schedule)}</p>

  return (
    <>
      {available.map((name) => (
        <Button
          key={name}
          variant="secondary"
          loading={writes[name].pending}
          disabled={writes[name].pending}
          onClick={() => {
            writes[name].reset()
            setKey(crypto.randomUUID())
            confirm(name)
          }}
        >
          {scheduleActions[name].label}
        </Button>
      ))}
      {(confirming === "pause" || confirming === "resume") && (
        <ActionConfirm
          action={scheduleActions[confirming]}
          write={writes[confirming]}
          input={{ revision: schedule.revision }}
          cancel={close}
          done={done(confirming)}
        >
          {body}
        </ActionConfirm>
      )}
      {confirming === "trigger" && (
        <ActionConfirm
          action={scheduleActions.trigger}
          write={writes.trigger}
          input={{ key }}
          cancel={close}
          done={done("trigger")}
        >
          {body}
        </ActionConfirm>
      )}
    </>
  )
}
