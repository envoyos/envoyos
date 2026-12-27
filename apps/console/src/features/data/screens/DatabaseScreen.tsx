/**
 * Application databases and the shared PostgreSQL readings.
 * @stability unstable
 * @since 0.0.1
 */
import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { databaseAtom } from "../atoms/database.ts"
import { ApplicationDatabases } from "../components/ApplicationDatabases.tsx"
import { DatabaseReadings } from "../components/DatabaseReadings.tsx"
import { DatabaseReadingsSkeleton } from "../components/DataSkeletons.tsx"

/**
 * The host's per-app sizes load on their own.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatabaseScreen() {
  const { view } = useScreen()

  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
      <ApplicationDatabases />
      <QueryState atom={databaseAtom(view.since)} name="database" pending={<DatabaseReadingsSkeleton />}>
        {(summary) => <DatabaseReadings summary={summary} />}
      </QueryState>
    </PageColumn>
  )
}
