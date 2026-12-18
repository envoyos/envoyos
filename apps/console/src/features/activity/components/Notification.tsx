import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { ArrowUpRight, CaretRightIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { StatusMark } from "@envoyos/ui/status"
import { useRouter } from "@tanstack/react-router"
import { createContext, type ReactNode, use, useState } from "react"

import { notificationTarget } from "../../../components/RecordLinks.tsx"
import { statusKind } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, humanize, keyOf, state, title } from "../../../lib/records.ts"
import { ReadReceipt } from "./ReadReceipt.tsx"

const OpenMessage = createContext<((item: Entry) => void) | null>(null)

/** A read receipt can remove the selected row from the unread list. Keep the message open.
 * @internal
 */
export function InboxMessages({ children, initial }: { children: ReactNode; initial: Entry | undefined }) {
  const [message, open] = useState(initial)
  const router = useRouter()

  function close() {
    open(undefined)
    const url = new URL(location.href)
    if (url.searchParams.has("id")) {
      url.searchParams.delete("id")
      router.history.replace(url.pathname + url.search)
    }
  }

  return (
    <OpenMessage value={open}>
      {children}
      <Dialog
        open={!!message}
        onOpenChange={(value) => {
          if (!value) close()
        }}
      >
        {message && <Message key={keyOf(message)} item={message} />}
      </Dialog>
    </OpenMessage>
  )
}

/** @stability unstable */
export function Notification({ item }: { item: Entry }) {
  const open = use(OpenMessage)
  const unread = state(item).toLowerCase() === "unread"
  return (
    <button
      type="button"
      data-record=""
      aria-haspopup="dialog"
      className={"block w-full max-w-96 min-w-0 truncate text-[13px] text-left focus-ring hover:text-ink after:absolute after:inset-0 " +
        (unread ? "font-semibold text-ink" : "font-medium text-fg-muted")}
      title={title(item)}
      onClick={() => open?.(item)}
    >
      {title(item)}
    </button>
  )
}

function Message({ item }: { item: Entry }) {
  const { operator, view, href } = useScreen()
  const [history, showHistory] = useState(false)
  const target = notificationTarget(item.resource)

  return (
    <DialogContent>
      <DialogHeader className="gap-3 pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
          <AppLabel app={String(item.app ?? "system")} />
          {typeof item.updated === "number" && (
            <time dateTime={new Date(item.updated).toISOString()}>{display("updated", item.updated)}</time>
          )}
        </div>
        <DialogTitle className="wrap-anywhere">{title(item)}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        {typeof item.summary === "string" && item.summary !== title(item) &&
          <DialogDescription className="mb-3 whitespace-pre-line wrap-anywhere">{item.summary}</DialogDescription>}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <button
            type="button"
            aria-expanded={history}
            onClick={() => showHistory(!history)}
            className="focus-ring flex h-7 pointer-coarse:h-11 items-center gap-1 text-fg-muted hover:text-fg"
          >
            <CaretRightIcon size={14} className={"motion-safe:transition-transform" + (history ? " rotate-90" : "")} />
            Delivery history
          </button>
          {target && (
            <a
              href={href(target.page, target.id)}
              className="focus-ring inline-flex items-center pointer-coarse:min-h-11 gap-1 font-medium hover:underline"
            >
              {target.page === "runs" ? "View run" : target.page === "approvals" ? "Review request" : "View request"}
              <ArrowUpRight size={11} />
            </a>
          )}
        </div>
        {history && <DeliveryHistory id={keyOf(item)} />}
        {state(item).toLowerCase() === "unread" && (
          <ReadReceipt operator={operator} view={{ ...view, id: keyOf(item) }} />
        )}
      </DialogBody>
    </DialogContent>
  )
}

function DeliveryHistory({ id }: { id: string }) {
  const { operator, view } = useScreen()
  const { result, refresh } = useQuery(operator.detail({ ...view, id }))
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        Couldn’t load delivery history.
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  const loading = result._tag === "Initial"
  const entries: ReadonlyArray<Entry> = loading
    ? [
      { label: "Telegram", state: "sent", at: Date.now() },
      { label: "Email", state: "pending", reason: "Quiet hours", due: Date.now() }
    ]
    : result.value
  if (!entries.length) return <p className="mt-2 text-xs text-fg-muted">No delivery history</p>

  return (
    <Skeleton loading={loading} label="Loading delivery history">
      <ul aria-label="Delivery history" className="mt-2 grid gap-2 rounded-lg bg-field px-3 py-2.5 text-xs">
        {entries.map((entry) => <Delivery key={[entry.id, entry.channel, entry.label].join("/")} entry={entry} />)}
      </ul>
    </Skeleton>
  )
}

function Delivery({ entry }: { entry: Entry }) {
  const state = String(entry.state ?? "")
  const due = state === "pending" && typeof entry.due === "number"
  const when = due ? entry.due : entry.finished ?? entry.at
  const fullTime = display("at", when)
  const time = fullTime.replace(/^Today /, "").replace(/^Yesterday /, "yesterday ")
  const reason = typeof entry.reason === "string" && !/^(ready|accepted|provider accepted)$/i.test(entry.reason)
    ? entry.reason :
    undefined
  return (
    <li className="flex items-start gap-2">
      <span className="mt-px shrink-0">
        <StatusMark kind={state === "accepted" ? "success" : statusKind(state)} />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 wrap-anywhere">
        <span className="font-medium">{String(entry.label ?? "Inbox only")}</span>
        <span className="text-fg-muted tabular-nums" title={fullTime}>
          {due ? "Due" : humanize(state)} {state ? time : fullTime}
        </span>
        {reason && <span className="w-full text-fg-muted">{reason.includes(" ") ? reason : humanize(reason)}</span>}
      </div>
    </li>
  )
}
