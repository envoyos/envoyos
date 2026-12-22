/**
 * The activity pages the shell lists, links and frames.
 * @stability unstable
 * @since 0.0.1
 */
import { ActivityIcon, InboxIcon } from "@envoyos/ui/icons"

import type { PageDefinition } from "../../shell/model/pageDefinition.ts"

/**
 * The activity pages, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const activityPages = {
  activity: {
    label: "Activity",
    icon: ActivityIcon,
    section: "Console",
    description:
      "Follow workspace changes by date and application. Open individual events to inspect their source, resource and related request trace.",
    records: false
  },
  inbox: {
    label: "Inbox",
    icon: InboxIcon,
    section: "Inbox",
    description: "Read notifications from your applications and mark messages as read in your private workspace inbox.",
    records: false,
    views: [["All", ""], ["Unread", "unread"]]
  }
} as const satisfies Record<string, PageDefinition>
