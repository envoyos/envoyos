import type { GoalProgress as Progress } from "@envoyos/tide-domain/accounts/GoalProgress"
import { EmptyIcon } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { GoalProgress } from "@envoyos/tide-ui/tide/results/goal-progress"
import { Link } from "@tanstack/react-router"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { TargetIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { DataCard } from "../../../components/DataCard.tsx"

const ICON = (
  <EmptyIcon>
    <TargetIcon />
  </EmptyIcon>
)

const LINK = "rounded-xs font-medium text-accent-700 underline-offset-4 focus-ring hover:underline dark:text-accent"

interface Shown {
  readonly progress: Progress | null
}

// The shape the skeleton is measured from.
const SAMPLE: Shown = {
  progress: {
    goal: {
      followers: 5_000,
      by: DateTime.makeUnsafe(0),
      since: DateTime.makeUnsafe(0),
      startValue: 3_000
    },
    current: 3_400,
    done: 0.4,
    neededPerDay: 20,
    onTrack: true
  }
}

/**
 * The follower goal in the account's brief and how it is going; with none set, where to set it.
 */
export function GoalCard({
  goal,
  timeZone,
  onRetry
}: {
  readonly goal: AsyncResult.AsyncResult<Progress | null, unknown>
  readonly timeZone: string
  readonly onRetry: () => void
}) {
  const render = useCallback(({ progress }: Shown) => {
    if (progress === null) {
      return (
        <div className="flex items-center gap-3">
          {ICON}
          <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">
            Set a follower goal in <Link to="/settings/accounts" className={LINK}>Settings, Accounts</Link>.
          </p>
        </div>
      )
    }
    const by = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" })
      .format(progress.goal.by.epochMilliseconds)
    return (
      <GoalProgress
        current={progress.current}
        target={progress.goal.followers}
        done={progress.done}
        by={by}
        neededPerDay={progress.neededPerDay}
        onTrack={progress.onTrack}
      />
    )
  }, [timeZone])

  const data = useMemo(() => (AsyncResult.isSuccess(goal) ? { progress: goal.value } : undefined), [goal])
  return (
    <DataCard title="Goal">
      {AsyncResult.isFailure(goal) ?
        <LoadProblem onRetry={onRetry}>Couldn't load your goal.</LoadProblem> :
        (
          <Skeleton
            data={data}
            sample={SAMPLE}
            label="Loading your goal"
          >
            {render}
          </Skeleton>
        )}
    </DataCard>
  )
}
