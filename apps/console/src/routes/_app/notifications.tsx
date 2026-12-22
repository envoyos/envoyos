/**
 * The Notifications page: channels, delivery rules and test results.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { channelsAtom } from "../../features/settings/atoms/channels.ts"
import { preferencesAtom } from "../../features/settings/atoms/delivery.ts"
import { NotificationsSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { NotificationsScreen } from "../../features/settings/screens/NotificationsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the channels and delivery preferences.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/notifications")({
  staticData: { page: "notifications", detailPage: true },
  loader: ({ context }) => preload(context.registry, channelsAtom, preferencesAtom),
  pendingComponent: NotificationsSkeleton,
  errorComponent: RouteFailure,
  component: NotificationsScreen
})
