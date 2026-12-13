import { Predicate } from "effect"
import { useState } from "react"
import { destinations } from "../../../components/RecordProperties.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"
import { ReadReceipt } from "./ReadReceipt.tsx"

/** @stability unstable */
export function Notification({ item }: { item: Entry }) {
  const { view, operator, href } = useScreen()
  const [open, setOpen] = useState(false)
  const unread = state(item).toLowerCase() === "unread"
  const resource = item.resource
  const destination =
    Predicate.isObject(resource) && typeof resource.type === "string" && typeof resource.id === "string"
      ? destinations.get(resource.type)
      : undefined
  return (
    <div className="min-w-0 whitespace-normal">
      <button
        type="button"
        data-record=""
        className="block w-full text-left focus-ring"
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
      {open && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-fg-muted">
          {unread && <ReadReceipt operator={operator} view={{ ...view, id: keyOf(item) }} />}
          {typeof item.app === "string" && item.app !== "system" && (
            <a className="hover:text-fg hover:underline" href={href("applications", item.app)}>View application</a>
          )}
          {destination && Predicate.isObject(resource) && (
            <a className="hover:text-fg hover:underline" href={href(destination, String(resource.id))}>
              View {String(resource.type)}
            </a>
          )}
          {!destination && (!item.app || item.app === "system") && <code className="select-all">{keyOf(item)}</code>}
        </div>
      )}
    </div>
  )
}
