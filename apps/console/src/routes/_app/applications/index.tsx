/**
 * The Applications page: registered and installed apps, then the application host.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { applicationsAtom } from "../../../features/platform/atoms/applications.ts"
import { ApplicationsSkeleton } from "../../../features/platform/components/ApplicationsSkeleton.tsx"
import { ApplicationsScreen } from "../../../features/platform/screens/ApplicationsScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the apps.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/")({
  staticData: { page: "applications" },
  loader: ({ context }) => preload(context.registry, applicationsAtom),
  pendingComponent: ApplicationsSkeleton,
  errorComponent: RouteFailure,
  component: ApplicationsScreen
})
