/**
 * An activity event's name, linking to the event.
 * @stability unstable
 * @since 0.0.1
 */
import { ChevronRightIcon } from "@envoyos/ui/icons"

import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf } from "../../../lib/displayRecord.ts"
import type { Event } from "../../execution/model/event.ts"
import { eventTitle } from "../../execution/model/listings.ts"

/**
 * The event opens on the Events page at the same cursor, so an older event is still on the page it opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityLabel({ row, timeline }: { row: Event; timeline: boolean }) {
  const { href, view } = useScreen()
  return (
    <a
      data-record=""
      href={href("events", keyOf(row), view.before)}
      className={timeline ? "hover:underline" : "block max-w-80 truncate hover:underline"}
      title={String(row.name)}
    >
      {eventTitle(row)}
      {timeline && <ChevronRightIcon size={14} className="shrink-0 text-icon" />}
    </a>
  )
}
