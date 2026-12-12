import { useAtomValue } from "@effect/atom-react/Hooks"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { ScheduleSlot } from "@envoyos/tide-ui/tide/suggestions/schedule-dialog"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useMemo } from "react"
import { bestTimesAtom } from "../atoms/bestTimes.ts"
import { settingsAtom } from "../atoms/settings.ts"
import { activityAt, nextBestSlots } from "../lib/bestTimes.ts"
import { useNow } from "./useNow.ts"

/**
 * The best times for an account to post as the schedule dialog shows them: the best hours left today and tomorrow
 * (`undefined` while they load, none when they failed or nothing is known yet: any time can still be picked), and how
 * good any time is, for the time list's bars.
 */
export function useScheduleSlots(account: AccountId): {
  readonly slots: ReadonlyArray<ScheduleSlot> | undefined
  readonly shading: ((at: Date) => number) | undefined
} {
  const grid = useAtomValue(bestTimesAtom(account))
  const settings = useAtomValue(settingsAtom)
  const quietHours = AsyncResult.isSuccess(settings) ? settings.value.quietHours : null
  // A slot passes on the hour, so the list is read again every few minutes rather than every second.
  const now = useNow(5 * 60_000)
  return useMemo(() => {
    if (AsyncResult.isFailure(grid)) return { slots: [], shading: undefined }
    if (!AsyncResult.isSuccess(grid)) return { slots: undefined, shading: undefined }
    const known = grid.value
    return {
      slots: nextBestSlots(known, now, quietHours).map((slot) => ({
        at: new Date(slot.at),
        activity: slot.activity
      })),
      shading: known.basis === "none" ? undefined : (at: Date) => activityAt(known, at.getTime())
    }
  }, [grid, now, quietHours])
}
