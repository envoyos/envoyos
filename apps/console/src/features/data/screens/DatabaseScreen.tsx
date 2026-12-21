/**
 * Application databases and the shared PostgreSQL readings.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { databaseAtom } from "../atoms/database.ts"
import { ApplicationDatabases } from "../components/ApplicationDatabases.tsx"
import { DatabaseReadings } from "../components/DatabaseReadings.tsx"
import { DatabaseSkeleton } from "../components/DataSkeletons.tsx"

/**
 * The host's per-app sizes load on their own. Preview has no host, so it shows the shared readings only.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatabaseScreen() {
  const { operator, view } = useScreen()

  return (
    <>
      {!operator.preview && <ApplicationDatabases />}
      <QueryState atom={databaseAtom(view.since)} name="database" pending={<DatabaseSkeleton />}>
        {(summary) => <DatabaseReadings summary={summary} />}
      </QueryState>
    </>
  )
}
