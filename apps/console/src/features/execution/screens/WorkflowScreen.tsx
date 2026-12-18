/**
 * Workflow details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ExecutionRows } from "../components/ExecutionRows.tsx"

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
    <div className="grid min-w-0 gap-4">
      <RelatedActivity
        {...screen}
        page="runs"
        renderRows={(rows) => <ExecutionRows page="runs" rows={rows} />}
        match={(run) => run.job === row.name && (!row.app || run.app === row.app)}
      />
      <RelatedActivity
        {...screen}
        page="schedules"
        renderRows={(rows) => <ExecutionRows page="schedules" rows={rows} />}
        match={(schedule) => schedule.job === row.name && (!row.app || schedule.app === row.app)}
      />
    </div>
  )
}
