/**
 * The access pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { Fingerprint, KeyRound, Laptop, Share2Icon, ShieldCheck, UsersIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The access pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const accessPages = {
  guests: {
    label: "Members",
    icon: UsersIcon,
    section: "Access",
    description:
      "Manage guest invitations and review the access available to people who have been invited to your workspace.",
    records: false
  },
  shares: {
    label: "Sharing",
    icon: Share2Icon,
    section: "Access",
    description: "Review shared items, check link expiry and manage access to resources shared outside your workspace."
  },
  sessions: {
    label: "Sessions",
    icon: Fingerprint,
    section: "Access",
    description: "Review browser sessions and check when each sign-in expires.",
    records: false
  },
  devices: {
    label: "Devices",
    icon: Laptop,
    section: "Access",
    description:
      "Review paired devices and manage the connections that allow extensions and clients to access your applications.",
    recordPath: true
  },
  credentials: {
    label: "Credentials",
    icon: KeyRound,
    section: "Access",
    description:
      "Review credential metadata and manage access to encrypted secrets without displaying their stored values.",
    records: false
  },
  audit: {
    label: "Audit log",
    icon: ShieldCheck,
    section: "System",
    description:
      "Review administrative actions, check when access changed and inspect security events recorded by workspace."
  }
} as const satisfies Record<string, PageDefinition>
