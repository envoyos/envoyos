/**
 * The home pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { HouseIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The home pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const homePages = {
  overview: {
    label: "Overview",
    icon: HouseIcon,
    section: "Console",
    path: "/",
    description: "Check system health, resource usage and backups.",
    timeRange: true,
    title: "brand"
  }
} as const satisfies Record<string, PageDefinition>
