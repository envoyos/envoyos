import { appName } from "../../../lib/identity.ts"
// Settings' sections, as the section list shows them and the routes are named.

/** A section's path. */
export type SettingsPath =
  | "/settings/accounts"
  | "/settings/memory"
  | "/settings/extension"
  | "/settings/agent"
  | "/settings/ai"
  | "/settings/telegram"
  | "/settings/devices"
  | "/settings/profile"
  | "/settings/security"
  | "/settings/general"
  | "/settings/storage"

export interface SettingsSection {
  readonly to: SettingsPath
  readonly label: string
  readonly description: string
}

export const SETTINGS_SECTIONS: ReadonlyArray<SettingsSection> = [
  { to: "/settings/accounts", label: "X accounts", description: "Writing briefs, roles and account colors" },
  { to: "/settings/memory", label: "Memory", description: `What ${appName} knows, and what it proposes` },
  { to: "/settings/extension", label: "Extension", description: "Setup and capture health" },
  { to: "/settings/agent", label: "Agent", description: "Cycles, their times and connecting T3 Code" },
  { to: "/settings/ai", label: "AI usage", description: "Models, budget and what they cost" },
  { to: "/settings/telegram", label: "Telegram", description: "Reminders, alerts and quiet hours" },
  { to: "/settings/devices", label: "Devices", description: "Pair the extension and manage API tokens" },
  { to: "/settings/profile", label: "Profile", description: "Name, profile photo and workspace account" },
  { to: "/settings/security", label: "Security", description: "Passkeys, active sessions and sign-in history" },
  { to: "/settings/general", label: "Appearance", description: "Theme, accent color and time zone" },
  { to: "/settings/storage", label: "Storage", description: `Images ${appName} keeps for you` }
]

/** The section at `pathname`, if it is one. */
export const sectionAt = (pathname: string): SettingsSection | undefined =>
  SETTINGS_SECTIONS.find((section) => pathname === section.to || pathname.startsWith(`${section.to}/`))
