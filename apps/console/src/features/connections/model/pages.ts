/**
 * The connections pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { GlobeIcon, LinkIcon, PuzzleIcon, SendIcon, UserRound } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The connections pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const connectionsPages = {
  accounts: {
    label: "Accounts",
    icon: UserRound,
    section: "Connections",
    description:
      "Manage connected provider accounts, check connection status and inspect which applications have access.",
    recordPath: true
  },
  bindings: {
    label: "App access",
    icon: LinkIcon,
    section: "Connections",
    description: "Review which applications can use each connected account and manage the permissions granted to them.",
    recordPath: true
  },
  integrations: {
    label: "Tools",
    icon: PuzzleIcon,
    section: "Connections",
    description:
      "Explore available provider operations and review the actions that connected apps can request through workspace."
  },
  executions: {
    label: "Requests",
    icon: SendIcon,
    section: "Connections",
    description:
      "Inspect requests to connected services, review outcomes and follow the history of provider operations."
  },
  webhooks: {
    label: "Webhooks",
    icon: GlobeIcon,
    section: "Connections",
    description:
      "Inspect webhook subscriptions and delivery status to troubleshoot events exchanged with external services.",
    recordPath: true
  }
} as const satisfies Record<string, PageDefinition>
