import { useQuery } from "@envoyos/react/Requests"
import { useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"
import { ReadReceipt } from "./ReadReceipt.tsx"

/** @stability unstable */
export function Notification({ item }: { item: Entry }) {
  const { view, operator } = useScreen()
  const id = keyOf(item)
  const linked = useRouterState({ select: (state) => state.location.search.id === id })
  const [open, setOpen] = useState(linked)

  const unread = state(item).toLowerCase() === "unread"
  return (
    <div className="min-w-40 whitespace-normal">
      <button
        type="button"
        autoFocus={linked}
        data-record=""
        className="block w-full text-[13px] text-left focus-ring"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className={unread ? "font-semibold text-ink" : "font-medium text-fg-muted"}>{title(item)}</span>
        {typeof item.summary === "string" && (
          <span className={open ? "block text-xs text-fg-muted" : "block line-clamp-1 text-xs text-fg-muted"}>
            {item.summary}
          </span>
        )}
      </button>
      {open && <DeliveryHistory id={id} />}
      {open && unread && <ReadReceipt operator={operator} view={{ ...view, id }} />}
    </div>
  )
}

function DeliveryHistory({ id }: { id: string }) {
  const { operator, view } = useScreen()
  const { result } = useQuery(operator.detail({ ...view, id }))
  if (result._tag !== "Success") {
    return (
      <p className="mt-2 text-xs text-fg-muted">
        {result._tag === "Failure" ? "Delivery history unavailable" : "Loading deliveries…"}
      </p>
    )
  }
  return (
    <ul aria-label="Delivery history" className="mt-2 divide-y divide-hairline border-t border-hairline text-xs">
      {result.value.map((entry) => (
        <li key={[entry.id, entry.channel, entry.label].join("/")} className="grid gap-1 py-2">
          <span className="flex flex-wrap items-baseline justify-between gap-1">
            <strong className="font-medium">{String(entry.label ?? "Inbox only")}</strong>
            <span className="text-fg-muted tabular-nums">{new Date(Number(entry.at)).toLocaleString()}</span>
          </span>
          {entry.state != null && (
            <span className="text-fg-muted first-letter:uppercase">
              {[
                entry.state,
                entry.reason,
                entry.status && "HTTP " + String(entry.status),
                entry.state === "pending" && entry.due ? new Date(Number(entry.due)).toLocaleString() : ""
              ].filter(Boolean).join(" · ")}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
