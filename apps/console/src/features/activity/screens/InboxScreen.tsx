import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Illustration } from "@envoyos/ui/illustration"
import { useRouterState } from "@tanstack/react-router"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize, keyOf, title } from "../../../lib/records.ts"
import { InboxMessages } from "../components/Notification.tsx"

/** @stability unstable */
export function InboxScreen() {
  const { rows, href, view } = useScreen()
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("id") })
  const initial = rows.find((row) => keyOf(row) === requested)
  const missing = requested && !initial

  if (view.inbox === "alerts") {
    const active = rows.filter((row) => !row.resolved)
    return (
      <section className="px-3 py-4 @min-[720px]:px-[22px]">
        <header className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Open alerts</h2>
          <a className="text-xs text-fg-muted hover:underline" href={href("alerts")}>View all alerts →</a>
        </header>
        {active.length === 0 && (
          <div className="grid min-h-[45vh] content-center justify-items-center gap-3 p-5 text-center">
            <Illustration name="Alerts" />
            <p className="font-medium">No open alerts</p>
          </div>
        )}
        {active.map((alert) => (
          <a
            key={keyOf(alert)}
            href={href("incidents", keyOf(alert))}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-hairline py-3 hover:text-ink @min-[540px]:grid-cols-[minmax(0,1fr)_minmax(0,25%)_7rem]"
          >
            <span className="col-span-2 wrap-anywhere @min-[540px]:col-span-1">
              {alert.title ? title(alert) : humanize(title(alert))}
            </span>
            <span className="truncate text-xs text-fg-muted">
              <AppLabel app={String(alert.app ?? "system")} />
            </span>
            <StatusValue name={String(alert.severity ?? "Alert")} />
          </a>
        ))}
      </section>
    )
  }

  return (
    <InboxMessages key={requested} initial={initial}>
      {view.inbox === "unread" && !rows.length ?
        (
          <section className="grid min-h-[45vh] content-center justify-items-center gap-3 p-5 text-center">
            <Illustration name="Inbox" />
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
