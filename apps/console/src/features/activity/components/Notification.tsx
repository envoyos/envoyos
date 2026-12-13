import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"
import { ReadReceipt } from "./ReadReceipt.tsx"

/** @stability unstable */
export function Notification({ item }: { item: Entry }) {
  const { view, operator } = useScreen()
  const [open, setOpen] = useState(false)
  const unread = state(item).toLowerCase() === "unread"
  return (
    <div className="min-w-40 whitespace-normal">
      <button
        type="button"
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
      {open && unread && <ReadReceipt operator={operator} view={{ ...view, id: keyOf(item) }} />}
    </div>
  )
}
