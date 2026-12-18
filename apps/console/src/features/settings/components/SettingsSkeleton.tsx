import { ScreenSkeleton } from "../../../components/ScreenSkeleton.tsx"
import { NotificationsScreen } from "../screens/NotificationsScreen.tsx"
import { ProviderChecks } from "../screens/ProviderChecks.tsx"
import { SettingsScreen } from "../screens/SettingsScreen.tsx"
import { UpdatesScreen } from "../screens/UpdatesScreen.tsx"

const preferences = ["*", "activity"].map((category) => ({
  app: "*",
  category,
  preference: { channels: ["email"], timezone: "UTC", urgentBypass: false, quiet: { start: 1320, end: 480 } }
}))

const services = [
  "Observability",
  "Object storage",
  "Email",
  "Cache",
  "Backups",
  "Embeddings",
  "Search",
  "Realtime",
  "Credentials",
  "Rate limits",
  "Media",
  "Error reports",
  "PDF",
  "OCR",
  "Geocoding",
  "SMS",
  "Upload scanning",
  "Public assets"
].map((name) => ({ name, provider: "Service", detail: "Connection verified", status: "Connected" }))

const channels = [{ name: "Email address", kind: "email", verified: 1 }]

const releases = [{
  version: "1.0.0",
  available: "1.1.0",
  approval: "0".repeat(64),
  rollback: { version: "0.9.0", approval: "0".repeat(64), compatible: true },
  checkedAt: 1700000000000,
  channel: "stable",
  mode: "notify",
  migrations: 1,
  notes: "Release notes and installation details.",
  pending: false,
  result: null
}]

/** @internal */
export function SettingsSkeleton() {
  return (
    <ScreenSkeleton rows={preferences}>
      <SettingsScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function ServicesSkeleton() {
  return (
    <ScreenSkeleton rows={services}>
      <ProviderChecks />
    </ScreenSkeleton>
  )
}

/** @internal */
export function NotificationsSkeleton() {
  return (
    <ScreenSkeleton rows={channels}>
      <NotificationsScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function UpdatesSkeleton() {
  return (
    <ScreenSkeleton rows={releases}>
      <UpdatesScreen />
    </ScreenSkeleton>
  )
}
