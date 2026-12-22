/**
 * The Activity page: recent events across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { ActivitySkeleton } from "../../features/activity/components/ActivitySkeleton.tsx"
import { ActivityScreen } from "../../features/activity/screens/ActivityScreen.tsx"
import { eventsAtom } from "../../features/execution/atoms/events.ts"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

/**
 * Shows one page of events. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/activity")({
  staticData: { page: "activity" },
  validateSearch: listSearch,
  loaderDeps: ({ search }) => ({ before: search.before ?? "" }),
  loader: ({ context, deps }) => preload(context.registry, eventsAtom(deps.before)),
  pendingComponent: ActivitySkeleton,
  errorComponent: RouteFailure,
  component: ActivityScreen
})
