/**
 * The Events page: published events and their deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { eventDeliveriesAtom, eventsAtom } from "../../features/execution/atoms/events.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { EventsScreen } from "../../features/execution/screens/EventsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

/**
 * Shows one page of events and, with `?id=`, the deliveries of the open event. `?before=` holds the server cursor.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/events")({
  staticData: { page: "events", detailPage: true },
  validateSearch: listSearch,
  loaderDeps: ({ search }) => ({ before: search.before ?? "", id: search.id }),
  loader: ({ context, deps }) =>
    preload(context.registry, eventsAtom(deps.before), ...deps.id ? [eventDeliveriesAtom(deps.id)] : []),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: EventsScreen
})
