/**
 * The bell in the menu bar: approvals that wait for the owner and the newest inbox messages, each one press away.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useNow } from "@envoyos/react/Browser"
import { useFormat } from "@envoyos/ui/format-provider"
import { BellIcon } from "@envoyos/ui/icons"
import { Popover, PopoverContent, PopoverTrigger } from "@envoyos/ui/popover"
import type { Atom } from "effect/reactivity"
import { use } from "react"

import type { homeAtom } from "../../../atoms/home.ts"

type Summary = Extract<Atom.Type<typeof homeAtom>, { _tag: "Success" }>["value"]

type Row = Summary["inbox"][number]

const isUnread = (row: Row) => row.status.toLowerCase() === "unread"

// The list stays short enough to read at a glance. The inbox holds the rest.
const shown = 5

function Section({ title, rows, href }: {
  readonly title: string
  readonly rows: ReadonlyArray<Row>
  readonly href: string
}) {
  const identities = use(AppIdentities)
  const format = useFormat()
  const now = useNow(60000)

  if (!rows.length) return null

  return (
    <section className="p-1.5">
      <h3 className="px-2 pt-1 pb-1 text-xs text-fg-muted">{title}</h3>
      <ul>
        {rows.slice(0, shown).map((row) => (
          <li key={row.id}>
            <a
              href={href}
              className="focus-ring flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-hover active:bg-pressed"
            >
              <AppMark app={row.app} />
              <span className="grid min-w-0 flex-1">
                <span className={"truncate " + (row.status === "Read" ? "text-fg-muted" : "font-medium text-ink")}>
                  {row.title}
                </span>
                <span className="truncate text-xs text-fg-muted">
                  {identities.get(row.app)?.name ?? appName(row.app)}
                </span>
              </span>
              <time dateTime={new Date(row.updated).toISOString()} className="shrink-0 text-xs text-fg-subtle">
                {format.ago(row.updated, now)}
              </time>
              {isUnread(row) && (
                <span className="size-1.5 shrink-0 rounded-full bg-accent-solid">
                  <span className="sr-only">Unread</span>
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The bell and its list. Without a `summary` the list says it is still loading or cannot load.
 * @internal
 */
export function NotificationsMenu({ summary, unreachable, open, onOpenChange, links }: {
  readonly summary: Summary | null
  readonly unreachable: boolean
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly links: { readonly inbox: string; readonly approvals: string; readonly activity: string }
}) {
  const inbox = summary?.inbox ?? []
  const approvals = summary?.approvals ?? []
  const unread = inbox.filter(isUnread).length
  const waiting = unread + approvals.length

  return (
    <Popover open={open} onOpenChange={onOpenChange} presentation="popover" modal={false}>
      <PopoverTrigger
        bare
        aria-label={waiting ? "Notifications, " + waiting + " new" : "Notifications"}
        title="Notifications"
        className="relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-fg hover:bg-hover active:bg-pressed aria-expanded:bg-pressed"
      >
        <BellIcon size={16} />
        {waiting > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-[7px] right-[7px] size-1.5 rounded-full bg-accent-solid ring-2 ring-panel"
          />
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={9}
        aria-label="Notifications"
        className="z-50 w-88 max-w-[calc(100vw-1rem)] rounded-2xl bg-popover p-0 text-[13px]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-hairline px-3.5 py-2.5">
          <h2 className="font-medium text-ink">Notifications</h2>
          {unread > 0 && <span className="text-xs text-fg-muted tabular-nums">{unread} unread</span>}
        </header>
        {summary ?
          (
            <div className="max-h-[min(26rem,60dvh)] divide-y divide-hairline overflow-y-auto overscroll-contain">
              <Section title="Waiting for you" rows={approvals} href={links.approvals} />
              <Section title="Inbox" rows={inbox} href={links.inbox} />
              {!approvals.length && !inbox.length && (
                <p className="px-4 py-8 text-center text-fg-muted">You’re all caught up.</p>
              )}
            </div>
          ) :
          (
            <p role="status" className="px-4 py-8 text-center text-fg-muted">
              {unreachable ? "Can’t load notifications right now." : "Loading notifications…"}
            </p>
          )}
        <footer className="flex border-t border-hairline p-1.5">
          {[["Open inbox", links.inbox], ["Activity", links.activity]].map(([label, href]) => (
            <a
              key={label}
              href={href}
              className="focus-ring flex h-7 flex-1 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-hover hover:text-fg active:bg-pressed"
            >
              {label}
            </a>
          ))}
        </footer>
      </PopoverContent>
    </Popover>
  )
}
