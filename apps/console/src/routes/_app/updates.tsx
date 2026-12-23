/**
 * The Updates page: the host release and independent app versions.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { installedAtom } from "../../features/platform/atoms/applications.ts"
import { installationAtom } from "../../features/settings/atoms/installation.ts"
import { UpdatesSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { UpdatesScreen } from "../../features/settings/screens/UpdatesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the installation and its installed apps.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/updates")({
  staticData: { page: "updates", detailPage: true },
  loader: ({ context }) => preload(context.registry, installationAtom, installedAtom),
  pendingComponent: UpdatesSkeleton,
  errorComponent: RouteFailure,
  component: UpdatesScreen
})
