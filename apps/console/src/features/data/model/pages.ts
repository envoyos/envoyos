/**
 * The data pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import {
  ArchiveIcon,
  DatabaseIcon,
  HardDriveIcon,
  HistoryIcon,
  LayersIcon,
  Search,
  UploadIcon
} from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The data pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const dataPages = {
  database: {
    label: "PostgreSQL",
    icon: DatabaseIcon,
    section: "Database",
    description:
      "Check PostgreSQL health and inspect database activity and maintenance information for your workspace.",
    records: false,
    timeRange: true
  },
  storage: {
    label: "Files",
    icon: HardDriveIcon,
    section: "Files and backups",
    description:
      "Browse stored objects, review file sizes and inspect storage ownership and metadata across your applications.",
    recordPath: true
  },
  uploads: {
    label: "Uploads",
    icon: UploadIcon,
    section: "Files and backups",
    description:
      "Track file transfers, inspect incomplete uploads and identify items that need attention in your workspace."
  },
  cache: {
    label: "Cache",
    icon: LayersIcon,
    section: "Database",
    description: "Review cache activity and maintenance statistics for the services running on your server.",
    records: false
  },
  search: {
    label: "Search index",
    icon: Search,
    section: "Database",
    description: "Check indexing progress and inspect the search index used to find records across your workspace.",
    records: false
  },
  backups: {
    label: "Backups",
    icon: ArchiveIcon,
    section: "Files and backups",
    description:
      "Check the latest snapshot, repository check and restore test of each backup repository before a restore."
  },
  retention: {
    label: "Retention",
    icon: HistoryIcon,
    section: "Files and backups",
    description: "Choose how long EnvoyOS keeps history. Older records are removed every hour.",
    records: false
  }
} as const satisfies Record<string, PageDefinition>
