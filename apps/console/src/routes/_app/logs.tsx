import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { logsAtom } from "../../features/observability/atoms/logs.ts"
import { ObservabilitySkeleton } from "../../features/observability/components/ObservabilitySkeleton.tsx"
import { LogsScreen } from "../../features/observability/screens/LogsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/logs")({
  staticData: { page: "logs", ownsData: true },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location }) => preload(context.registry, logsAtom(parseRoute(location.href, "logs").view)),
  pendingComponent: ObservabilitySkeleton,
  errorComponent: RouteFailure,
  component: LogsScreen
})
