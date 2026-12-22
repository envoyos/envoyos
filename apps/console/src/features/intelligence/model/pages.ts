/**
 * The intelligence pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { Boxes, ChartLineIcon, HistoryIcon, LinkIcon, OrbitIcon, PlugIcon, WalletIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The intelligence pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const intelligencePages = {
  usage: {
    appInPlace: true,
    label: "Usage",
    icon: ChartLineIcon,
    section: "Intelligence",
    description:
      "Review AI usage and model costs across applications and compare recorded consumption with your spending limits.",
    records: false,
    apps: "intelligence"
  },
  models: {
    label: "Profiles",
    icon: Boxes,
    section: "Intelligence",
    description: "Create reusable model profiles and check provider pricing availability.",
    records: false
  },
  providers: {
    label: "Providers",
    icon: PlugIcon,
    section: "Intelligence",
    description: "Manage encrypted API keys and check which models each connection offers.",
    records: false
  },
  "ai-access": {
    label: "Model access",
    icon: LinkIcon,
    section: "Intelligence",
    description: "Choose which model each application can use for a task.",
    records: false,
    tab: "models"
  },
  agents: {
    label: "Agents",
    icon: OrbitIcon,
    section: "Intelligence",
    description:
      "Inspect registered agents and their available capabilities before reviewing recent tasks and execution outcomes.",
    records: false
  },
  "agent-runs": {
    label: "Agent runs",
    icon: HistoryIcon,
    section: "Intelligence",
    description:
      "Follow individual agent runs, check their status and inspect execution details when an operation fails.",
    recordPath: true,
    tab: "agents"
  },
  budgets: {
    label: "Budgets",
    icon: WalletIcon,
    section: "Intelligence",
    description:
      "Set spending limits for AI workloads and check how much of each application's budget remains available.",
    records: false,
    apps: "intelligence"
  },
  mcp: {
    label: "MCP",
    icon: PlugIcon,
    section: "Intelligence",
    description:
      "Review Model Context Protocol access and inspect the tools available to connected clients in your workspace.",
    records: false
  }
} as const satisfies Record<string, PageDefinition>
