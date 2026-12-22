/**
 * The Infrastructure page: host and process resource readings.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { infrastructureAtom } from "../../features/platform/atoms/infrastructure.ts"
import { InfrastructureSkeleton } from "../../features/platform/components/InfrastructureSkeleton.tsx"
import { InfrastructureScreen } from "../../features/platform/screens/InfrastructureScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * Loads the readings for the time window in the URL.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/infrastructure")({
  staticData: { page: "infrastructure" },
  loader: ({ context, location }) =>
    preload(context.registry, infrastructureAtom(parseRoute(location.href, "infrastructure").view.since)),
  pendingComponent: InfrastructureSkeleton,
  errorComponent: RouteFailure,
  component: InfrastructureScreen
})
