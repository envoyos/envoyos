import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { installationAtom, installedAppsAtom } from "../../features/settings/atoms/installation.ts"
import { UpdatesSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { UpdatesScreen } from "../../features/settings/screens/UpdatesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/updates")({
  staticData: { page: "updates", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, installationAtom, installedAppsAtom),
  pendingComponent: UpdatesSkeleton,
  errorComponent: RouteFailure,
  component: UpdatesScreen
})
