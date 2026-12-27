/**
 * The part of the platform API Home calls: the identity ceremonies, account and owner actions on the Home origin,
 * the Home bootstrap, the dashboard, the intent page, the palette's search and operations, the activity timeline with
 * its reference chips, the widget builder's assistant, the channels and push registration behind this device's
 * notifications, and the first-run setup. The preview serves exactly these groups.
 * @stability unstable
 * @since 0.0.1
 */
import { activity } from "@envoyos/api/Activity"
import { identityConfirm } from "@envoyos/api/Confirm"
import { dashboard } from "@envoyos/api/Dashboard"
import { identityAccount, identityCeremony, identityOwner } from "@envoyos/api/Identity"
import { intelligence } from "@envoyos/api/Intelligence"
import { intents } from "@envoyos/api/Intents"
import { notifications, systemPush } from "@envoyos/api/Notifications"
import { operations } from "@envoyos/api/Operations"
import { dashboardBootstrap } from "@envoyos/api/Overview"
import { references } from "@envoyos/api/References"
import { workspaceSearch } from "@envoyos/api/Settings"
import { setup } from "@envoyos/api/Setup"
import { HttpApi } from "effect/http-api"

/**
 * Home's API, as the preview serves it.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const HomeApi = HttpApi.make("home").add(
  identityCeremony,
  identityConfirm,
  identityAccount,
  identityOwner,
  dashboardBootstrap,
  dashboard,
  intelligence,
  intents,
  workspaceSearch.prefix("/system"),
  operations,
  activity,
  references,
  notifications,
  systemPush,
  setup
)

/**
 * How the panel names each API area.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const areaLabels = {
  identityCeremony: "Sign-in ceremonies",
  identityConfirm: "Confirm it’s you",
  identityAccount: "Account actions",
  identityOwner: "Owner settings",
  dashboardBootstrap: "Home startup",
  dashboard: "Dashboard",
  intelligence: "Widget builder",
  intents: "Open and share",
  workspaceSearch: "Search",
  operations: "Operations",
  activity: "Activity",
  references: "References",
  notifications: "Notifications",
  "push:system": "Push registration",
  setup: "First-run setup"
} as const
