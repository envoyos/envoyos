import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowsScreen() {
  const { selected: row, operator, view, href } = useScreen()

  return (
    <ResourceList layout="catalog" caption={(row) => [row.app, row.scope, row.group]}>
      {row && (
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
          <RelatedActivity
            page="runs"
            view={view}
            href={href}
            operator={operator}
            match={(run) => run.job === row.name}
          />
          <RelatedActivity
            page="schedules"
            view={view}
            href={href}
            operator={operator}
            match={(schedule) => schedule.job === row.name}
          />
        </div>
      )}
    </ResourceList>
  )
}
