/**
 * Inbox rows and the open message, with its delivery history and read receipt.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, CaretRightIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { StatusMark } from "@envoyos/ui/status"
import { useNavigate } from "@tanstack/react-router"
import { createContext, type ReactNode, use, useState } from "react"

import { notificationTarget } from "../../../components/RecordLinks.tsx"
import { statusKind } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { deliveryHistoryAtom } from "../atoms/inbox.ts"
import type { Delivery as DeliveryRecord, Notice } from "../model/notice.ts"
import { ReadReceipt } from "./ReadReceipt.tsx"

const targetLabels: Partial<Record<string, string>> = { runs: "View run", approvals: "Review request" }

const OpenMessage = createContext<((id: string) => void) | null>(null)

/**
 * Open a message from its row. A read receipt can remove the row from the unread list, so the open message is kept
 * here, not looked up again.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InboxMessages({ children, notices, initial }: {
  children: ReactNode
  notices: ReadonlyArray<Notice>
  initial: Notice | undefined
}) {
  const [message, open] = useState(initial)
  const navigate = useNavigate()

  function close() {
    open(undefined)
    void navigate({ to: "/inbox", search: (search) => ({ ...search, id: undefined }), replace: true })
  }

  return (
    <OpenMessage value={(id) => open(notices.find((notice) => notice.id === id))}>
      {children}
      <Dialog
        open={!!message}
        onOpenChange={(value) => {
          if (!value) close()
        }}
      >
        {message && <Message key={message.id} item={message} />}
      </Dialog>
    </OpenMessage>
  )
}

/**
 * A message's row in the inbox list. Unread messages are bold.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Notification(
  { item }: { item: { readonly id?: unknown; readonly title?: unknown; readonly status?: unknown } }
) {
  const open = use(OpenMessage)
  const unread = item.status === "Unread"
  const name = String(item.title ?? "")
  return (
    <button
      type="button"
      data-record=""
      aria-haspopup="dialog"
      className={"flex w-full max-w-96 min-w-0 items-center gap-2 text-[13px] text-left focus-ring hover:text-ink after:absolute after:inset-0 " +
        (unread ? "font-semibold text-ink" : "font-medium text-fg-muted")}
      title={name}
      onClick={() => open?.(String(item.id))}
    >
      <span aria-hidden="true" className={"size-1.5 shrink-0 rounded-full " + (unread ? "bg-accent" : "")} />
      <span className="truncate">{name}</span>
      {unread && <span className="sr-only">, unread</span>}
    </button>
  )
}

function Message({ item }: { item: Notice }) {
  const format = useFormat()
  const { href } = useScreen()
  const [history, showHistory] = useState(false)
  const target = notificationTarget(item.resource)

  return (
    <DialogContent>
      <DialogHeader className="gap-3 pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
          <AppLabel app={item.app ?? "system"} />
          {item.updated !== undefined && (
            <time dateTime={new Date(item.updated).toISOString()}>{display("updated", item.updated, format)}</time>
          )}
        </div>
        <DialogTitle className="wrap-anywhere">{item.title}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        {item.summary !== undefined && item.summary !== item.title &&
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
              {targetLabels[target.page] ?? "View request"}
              <ArrowUpRight size={11} />
            </a>
          )}
        </div>
        {history && <DeliveryHistory id={item.id} />}
        {item.status === "Unread" && <ReadReceipt id={item.id} />}
      </DialogBody>
    </DialogContent>
  )
}

function DeliveryHistory({ id }: { id: string }) {
  const result = useAtomValue(deliveryHistoryAtom(id))
  const refresh = useAtomRefresh(deliveryHistoryAtom(id))
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        Couldn’t load delivery history.
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  const loading = result._tag === "Initial"
  const entries: ReadonlyArray<DeliveryRecord> = loading
    ? [
      { label: "Telegram", state: "sent", at: Date.now() },
      { label: "Email", state: "pending", reason: "Quiet hours", at: Date.now(), due: Date.now() }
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

function Delivery({ entry }: { entry: DeliveryRecord }) {
  const format = useFormat()
  const state = entry.state ?? ""
  const due = state === "pending" && entry.due != null
  const when = due ? entry.due : entry.finished ?? entry.at
  const fullTime = display("at", when, format)
  const time = fullTime.replace(/^Today /, "").replace(/^Yesterday /, "yesterday ")
  const reason = entry.reason && !/^(ready|accepted|provider accepted)$/i.test(entry.reason)
    ? entry.reason :
    undefined
  return (
    <li className="flex items-start gap-2">
      <span className="mt-px shrink-0">
        <StatusMark kind={statusKind(state)} />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 wrap-anywhere">
        <span className="font-medium">{entry.label ?? "Inbox only"}</span>
        <span className="text-fg-muted tabular-nums" title={fullTime}>
          {due ? "Due" : humanize(state)} {state ? time : fullTime}
        </span>
        {reason && <span className="w-full text-fg-muted">{reason.includes(" ") ? reason : humanize(reason)}</span>}
      </div>
    </li>
  )
}

/**
 * A notification as a list's name cell.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NoticeLabel({ row }: { row: Notice }) {
  return <Notification item={row} />
}
