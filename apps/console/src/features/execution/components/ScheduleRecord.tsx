/**
 * What a schedule's page says around its runs: the facts first, the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"

import { Detail, Details, Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { Status } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { recurrence, recurrenceZone } from "../model/recurrence.ts"
import type { Schedule } from "../model/schedule.ts"

/**
 * The schedule's status, app, recurrence and next run.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleFacts({ row: schedule }: { row: Schedule }) {
  const format = useFormat()
  const next = schedule.paused || schedule.deleted ? null : schedule.nextAt

  return (
    <Facts>
      <Fact label="Status">
        <Status row={schedule} />
      </Fact>
      <Fact label="Application">
        <AppLink app={schedule.app} />
      </Fact>
      <Fact label="Repeats">{recurrence(schedule, format) || "—"}</Fact>
      <Fact label="Next run">
        {next === null
          ? "—"
          : <time title={format.dateTime(next, { seconds: true })}>{display("nextAt", next, format)}</time>}
      </Fact>
    </Facts>
  )
}

const missedRuns = (schedule: Schedule) =>
  schedule.misfire === "skip"
    ? "Skipped"
    : schedule.misfire === "catch_up_all"
    ? "Up to " + String(schedule.catchUpLimit) + " run later"
    : "The latest one runs later"

/**
 * What happens to missed and late runs, the time zone and the schedule's ID.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleDetails({ row: schedule }: { row: Schedule }) {
  const format = useFormat()
  const zone = recurrenceZone(schedule)

  return (
    <Details>
      <Detail label="Missed runs">{missedRuns(schedule)}</Detail>
      {schedule.expiresAfterMs != null && (
        <Detail label="Late runs">Dropped after {format.duration(schedule.expiresAfterMs)}</Detail>
      )}
      {schedule.retrySafe === false && <Detail label="Run now">Off, because repeating this job is not safe</Detail>}
      {zone && <Detail label="Time zone">{zone.replaceAll("_", " ")}</Detail>}
      <Detail label="Schedule ID">
        <Identifier value={schedule.id} />
      </Detail>
    </Details>
  )
}
