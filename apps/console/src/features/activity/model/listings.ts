/**
 * How the Activity and Inbox lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationActivity, IllustrationInbox } from "@envoyos/ui/illustrations/workspace"

import { eventColumns, sharedColumns } from "../../../components/columns.tsx"
import { notificationTarget } from "../../../components/RecordLinks.tsx"
import { keyOf } from "../../../lib/displayRecord.ts"
import type { Listing } from "../../../lib/listing.ts"
import type { Event } from "../../execution/model/event.ts"
import { eventList, eventTitle } from "../../execution/model/listings.ts"
import { ActivityLabel } from "../components/ActivityLabel.tsx"
import { NoticeLabel } from "../components/Notification.tsx"
import type { Notice } from "./notice.ts"

/**
 * The event stream, newest first. `before` is the server cursor the page shows, which event links keep.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function activityList(before: string): Listing<Event> {
  return {
    columns: [...sharedColumns, ...eventColumns],
    title: eventTitle,
    heading: eventList.heading,
    hidden: ["revision", "version", ...eventColumns.map(({ id }) => id)],
    link: (row, href) => href("events", keyOf(row), before),
    inline: true,
    Label: ActivityLabel,
    empty: { artwork: IllustrationActivity }
  }
}

/**
 * The owner's notifications, or only the unread ones. Each row opens the record it is about.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const inboxList = (unread: boolean): Listing<Notice> => unread ? unreadInbox : allInbox

function inbox(unread: boolean): Listing<Notice> {
  return {
    columns: sharedColumns,
    heading: "Message",
    hidden: ["status", "urgency", "count"],
    link: (row, href) => {
      const target = notificationTarget(row.resource)
      return target && href(target.page, target.id)
    },
    inline: true,
    Label: NoticeLabel,
    summaries: false,
    empty: { artwork: IllustrationInbox, title: unread ? "No unread messages" : "Your inbox is empty" }
  }
}

const allInbox = inbox(false)
const unreadInbox = inbox(true)
