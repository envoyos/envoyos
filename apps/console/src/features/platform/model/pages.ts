/**
 * The platform pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { GaugeIcon, LayoutGridIcon, MonitorIcon, RocketIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The platform pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const platformPages = {
  applications: {
    recordReplacesList: true,
    label: "Applications",
    icon: LayoutGridIcon,
    section: "Applications",
    description:
      "Browse installed applications, check registered capabilities and open the logs, traces and workflows associated with each app.",
    recordPath: true,
    appRecord: true
  },
  deployments: {
    label: "Deployments",
    icon: RocketIcon,
    section: "Applications",
    description:
      "Inspect the running workspace release, confirm its revision and readiness and review which capabilities the server reports.",
    recordPath: true
  },
  machines: {
    label: "Machines",
    icon: MonitorIcon,
    section: "Applications",
    description:
      "Review worker heartbeats, compare reported and approved capacity and investigate the recent jobs assigned to each machine.",
    recordPath: true
  },
  infrastructure: {
    label: "Resources",
    icon: GaugeIcon,
    section: "Applications",
    description:
      "Check server resources and inspect the latest infrastructure samples to identify capacity limits in your workspace.",
    records: false,
    timeRange: true
  }
} as const satisfies Record<string, PageDefinition>
