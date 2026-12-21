import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { errorsAtom } from "../../features/observability/atoms/errors.ts"
import { ObservabilitySkeleton } from "../../features/observability/components/ObservabilitySkeleton.tsx"
import { ErrorsScreen } from "../../features/observability/screens/ErrorsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/errors")({
  staticData: { page: "errors", detailPage: true, ownsData: true },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location }) => {
    const { view } = parseRoute(location.href, "errors")

    return preload(context.registry, errorsAtom(view.since, view.app))
  },
  pendingComponent: ObservabilitySkeleton,
  errorComponent: RouteFailure,
  component: ErrorsScreen
})
