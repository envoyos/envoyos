/**
 * Schedules, with the open one beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { scheduleHistoryAtom, schedulesAtom } from "../atoms/schedules.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { ScheduleActions } from "../components/ScheduleActions.tsx"
import { scheduleList, scheduleRecord } from "../model/listings.ts"

/**
 * Every schedule. The open schedule shows its submitted runs and its controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SchedulesScreen() {
  const { scheduleId } = useParams({ strict: false })

  return (
    <QueryState atom={schedulesAtom} name="schedules" pending={<ExecutionSkeleton />}>
      {(schedules) => {
        const selected = schedules.find((schedule) => schedule.id === scheduleId)
        return (
          <ResourceList
            listing={scheduleList}
            record={scheduleRecord}
            rows={schedules}
            next={null}
            selected={selected}
            related={selected && scheduleHistoryAtom(selected.id)}
            controls={selected && <ScheduleActions schedule={selected} />}
          />
        )
      }}
    </QueryState>
  )
}
