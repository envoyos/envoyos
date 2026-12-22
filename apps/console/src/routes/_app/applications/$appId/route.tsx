/**
 * The layout route of one app.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../../components/RouteFailure.tsx"
import { applicationsAtom } from "../../../../features/platform/atoms/applications.ts"
import { ApplicationsSkeleton } from "../../../../features/platform/components/ApplicationsSkeleton.tsx"
import { ApplicationScreen } from "../../../../features/platform/screens/ApplicationScreen.tsx"
import { preload } from "../../../../lib/preload.ts"

/**
 * The app header and tab bar. Each tab is a child route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId")({
  staticData: { page: "applications", detailPage: true },
  loader: ({ context }) => preload(context.registry, applicationsAtom),
  pendingComponent: ApplicationsSkeleton,
  errorComponent: RouteFailure,
  component: ApplicationScreen
})
