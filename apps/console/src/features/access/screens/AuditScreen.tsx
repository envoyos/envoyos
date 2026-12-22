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
import { auditList, auditRecord } from "../model/listings.ts"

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
          listing={auditList}
          record={auditRecord}
          rows={page.items}
          next={page.next}
          selected={page.items.find(({ id }) => id === view.id)}
        />
      )}
    </QueryState>
  )
}
