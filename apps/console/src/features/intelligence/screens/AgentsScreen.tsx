import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentsScreen() {
  const { selected: row, operator, view, href } = useScreen()

  return (
    <ResourceList layout="catalog" caption={(row) => [row.app]}>
      {row && typeof row.id === "string" && (
        <div className="mt-5">
          <RelatedActivity
            page="agent-runs"
            view={view}
            href={href}
            operator={operator}
            match={(run) => run.agent === row.id}
          />
        </div>
      )}
    </ResourceList>
  )
}
