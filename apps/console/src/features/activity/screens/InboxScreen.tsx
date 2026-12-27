/**
 * The owner's inbox, one server page at a time.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationInbox } from "@envoyos/ui/illustrations/workspace"
import { useSearch } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { inboxAtom } from "../atoms/inbox.ts"
import { InboxSkeleton } from "../components/ActivitySkeleton.tsx"
import { MarkAllRead } from "../components/MarkAllRead.tsx"
import { InboxMessages } from "../components/Notification.tsx"
import { inboxList } from "../model/listings.ts"

/**
 * A folder of messages. `?id=` opens one message; an ID outside the page says so and offers to clear it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InboxScreen() {
  const { href } = useScreen()
  const { id, folder, before = "" } = useSearch({ from: "/_app/inbox" })

  return (
    <QueryState atom={inboxAtom(folder, before)} name="inbox" pending={<InboxSkeleton />}>
      {({ items, next }) => {
        const initial = items.find((notice) => notice.id === id)
        return (
          <InboxMessages key={id} notices={items} initial={initial}>
            {folder === "unread" && !items.length ?
              (
                <section className="grid min-h-[45vh] content-center justify-items-center gap-3 p-5 text-center">
                  <IllustrationInbox />
                  <h2 className="font-medium">{before ? "No older unread messages" : "No unread messages"}</h2>
                  <a
                    className="text-xs text-fg-muted hover:underline"
                    href={href("inbox", "", "") + (before ? "&folder=unread" : "")}
                  >
                    {before ? "Return to latest" : "View all messages"}
                  </a>
                </section>
              )
              : (
                <ResourceList
                  listing={inboxList(folder === "unread")}
                  rows={items}
                  next={next}
                  selected={undefined}
                  toolbar={items.length ? <MarkAllRead /> : undefined}
                  header={id && !initial && (
                    <p role="status" className="px-3 py-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
                      This message is outside the current page.{" "}
                      <a className="underline" href={href("inbox")}>Clear selection</a>
                    </p>
                  )}
                />
              )}
          </InboxMessages>
        )
      }}
    </QueryState>
  )
}
