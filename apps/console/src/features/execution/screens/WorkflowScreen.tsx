/**
 * Workflow details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
      <RelatedActivity
        {...screen}
        page="runs"
        match={(run) => run.job === row.name && (!row.app || run.app === row.app)}
      />
      <RelatedActivity
        {...screen}
        page="schedules"
        match={(schedule) => schedule.job === row.name && (!row.app || schedule.app === row.app)}
      />
    </div>
  )
}
