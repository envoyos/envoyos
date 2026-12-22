/**
 * The Settings page: workspace settings, addresses and delivery rules.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { hostStatusAtom } from "../../features/platform/atoms/host.ts"
import { preferencesAtom } from "../../features/settings/atoms/delivery.ts"
import { SettingsSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { SettingsScreen } from "../../features/settings/screens/SettingsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the host status and delivery preferences.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/settings")({
  staticData: { page: "settings", detailPage: true },
  loader: ({ context }) => preload(context.registry, hostStatusAtom, preferencesAtom),
  pendingComponent: SettingsSkeleton,
  errorComponent: RouteFailure,
  component: SettingsScreen
})
