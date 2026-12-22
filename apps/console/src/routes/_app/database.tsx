/**
 * The Database page: app databases and the shared PostgreSQL readings.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { databaseAtom } from "../../features/data/atoms/database.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { DatabaseScreen } from "../../features/data/screens/DatabaseScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * Loads the readings for the time window in the URL.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/database")({
  staticData: { page: "database", detailPage: false },
  loader: ({ context, location }) =>
    preload(context.registry, databaseAtom(parseRoute(location.href, "database").view.since)),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: DatabaseScreen
})
