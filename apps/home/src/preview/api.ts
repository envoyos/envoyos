/**
 * The part of the platform API Home calls: the identity ceremonies, account and owner actions on the Home origin,
 * the Home bootstrap, the dashboard, and the channels and push registration behind this device's notifications. The
 * preview serves exactly these groups.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard } from "@envoyos/api/Dashboard"
import { identityAccount, identityCeremony, identityOwner } from "@envoyos/api/Identity"
import { notifications, systemPush } from "@envoyos/api/Notifications"
import { dashboardBootstrap } from "@envoyos/api/Overview"
import { HttpApi } from "effect/http-api"

/**
 * Home's API, as the preview serves it.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const HomeApi = HttpApi.make("home").add(
  identityCeremony,
  identityAccount,
  identityOwner,
  dashboardBootstrap,
  dashboard,
  notifications,
  systemPush
)

/**
 * How the panel names each API area.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const areaLabels = {
  identityCeremony: "Sign-in ceremonies",
  identityAccount: "Account actions",
  identityOwner: "Owner settings",
  dashboardBootstrap: "Home startup",
  dashboard: "Dashboard",
  notifications: "Notifications",
  "push:system": "Push registration"
} as const
