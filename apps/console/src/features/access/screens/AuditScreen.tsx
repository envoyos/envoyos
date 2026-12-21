/**
 * The identity audit log, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { auditAtom } from "../atoms/access.ts"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"

// Who did what, when, and for share records the terms granted. Nothing else reaches the properties view.
const shownProperties = [
  "action",
  "decision",
  "at",
  "actor",
  "target",
  "trace",
  "audience",
  "resource",
  "resourceName",
  "resourceId",
  "actions",
  "grantExpires"
]

/**
 * List audit records with the open one beside the list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AuditScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={auditAtom(view.before)} name="audit log" pending={<AccessSkeleton />}>
      {(page) => (
        <ResourceList
          rows={page.items}
          next={page.next}
          selected={page.items.find(({ id }) => id === view.id)}
          properties={shownProperties}
        />
      )}
    </QueryState>
  )
}
