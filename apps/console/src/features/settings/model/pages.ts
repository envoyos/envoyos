/**
 * The settings pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { BellIcon, DownloadIcon, HardDriveIcon, SettingsIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The settings pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const settingsPages = {
  settings: {
    label: "General",
    icon: SettingsIcon,
    section: "Workspace",
    description: "Manage host settings, provider credentials and notification delivery.",
    records: false,
    title: "area",
    params: ["area"]
  },
  notifications: {
    label: "Notifications",
    icon: BellIcon,
    section: "Workspace",
    description: "Add an email address, connect a private Telegram chat and review your delivery channels.",
    records: false
  },
  services: {
    label: "Services",
    icon: HardDriveIcon,
    section: "System",
    description: "Connect shared services and check app access, usage and failures.",
    records: false
  },
  updates: {
    label: "Updates",
    icon: DownloadIcon,
    section: "System",
    description: "Check for releases, review migrations and manage the apps available on this installation.",
    records: false
  }
} as const satisfies Record<string, PageDefinition>
