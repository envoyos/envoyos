/**
 * Applications view.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { applicationsAtom } from "../atoms/applications.ts"
import { ApplicationHost } from "../components/ApplicationHost.tsx"
import { ApplicationsSkeleton } from "../components/ApplicationsSkeleton.tsx"
import { applicationList } from "../model/listings.ts"

/**
 * Registered and installed apps, then the application host panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationsScreen() {
  return (
    <QueryState atom={applicationsAtom} name="applications" pending={<ApplicationsSkeleton />}>
      {(rows) => (
        <>
          {/* Without apps the list takes only its own height, so a new owner sees the catalog under it at once. */}
          <div className={rows.length > 0 ? "h-full" : undefined}>
            <ResourceList listing={applicationList} rows={rows} />
          </div>
          <ApplicationHost />
        </>
      )}
    </QueryState>
  )
}
