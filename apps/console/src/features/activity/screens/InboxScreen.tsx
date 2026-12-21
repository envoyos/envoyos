import { IllustrationInbox } from "@envoyos/ui/illustrations/workspace"
import { useRouterState } from "@tanstack/react-router"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf } from "../../../lib/records.ts"
import { InboxMessages } from "../components/Notification.tsx"

/** @stability unstable */
export function InboxScreen() {
  const { rows, href, view } = useScreen()
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("id") })
  const initial = rows.find((row) => keyOf(row) === requested)
  const missing = requested && !initial

  return (
    <InboxMessages key={requested} initial={initial}>
      {view.inbox === "unread" && !rows.length ?
        (
          <section className="grid min-h-[45vh] content-center justify-items-center gap-3 p-5 text-center">
            <IllustrationInbox />
            <h2 className="font-medium">{view.before ? "No older unread messages" : "No unread messages"}</h2>
            <a
              className="text-xs text-fg-muted hover:underline"
              href={href("inbox", "", "") + (view.before ? "&folder=unread" : "")}
            >
              {view.before ? "Return to latest" : "View all messages"}
            </a>
          </section>
        )
        : (
          <ResourceList
            header={missing && (
              <p role="status" className="px-3 py-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
                This message is outside the current page.{" "}
                <a className="underline" href={href("inbox")}>Clear selection</a>
              </p>
            )}
          />
        )}
    </InboxMessages>
  )
}
