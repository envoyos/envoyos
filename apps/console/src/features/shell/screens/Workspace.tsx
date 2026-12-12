/**
 * URL-owned selection, time range and filters survive browser navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { useLive } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { MenuIcon, RefreshCwIcon, Search } from "@envoyos/ui/icons"
import { Illustration } from "@envoyos/ui/illustration"
import { Launcher } from "@envoyos/ui/Launcher"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { Predicate } from "effect"
import { useEffect, useRef, useState } from "react"

import type { bind } from "../../../lib/atomRegistry.ts"
import { Collection } from "../../records/components/Collection.tsx"
import { Confirm } from "../../records/components/Confirm.tsx"
import { Inspector } from "../../records/components/Inspector.tsx"
import type { Change } from "../../records/model/actions.ts"
import { type Entry, keyOf, title } from "../../records/model/records.ts"
import { Navigation } from "../components/Navigation.tsx"
import { type Page, pages } from "../model/pages.ts"

import { listView, parseRoute, windows } from "../../../routes/view.ts"

function Watch({ origin, refresh }: { origin: string; refresh: () => void }) {
  const connection = useLive({ baseUrl: origin + "/system", app: "system" }, refresh)
  return connection === "disconnected"
    ? <div className="bg-panel px-[22px] py-2 text-xs text-fg-muted [&_a]:underline" role="status">Reconnecting…</div>
    : null
}

/**
 * Only live mounts subscribe to the operator stream.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Workspace(
  { operator, scenario, origin }: { operator: ReturnType<typeof bind>; scenario: string | null; origin: string }
) {
  const router = useRouter()
  const current = useRouterState({ select: (s) => s.location.href })
  const { url, params, page, name, Icon, view } = parseRoute(current)
  const { since, id, mode } = view
  const query = operator.list(listView(view))
  const { result, refresh } = useQuery(query)
  const rows = result._tag === "Success" ? result.value : []
  const selected = id && page !== "traces" ? rows.find((row) => keyOf(row) === id) : undefined
  const [mobile, setMobile] = useState(false)
  const [change, setChange] = useState<Change | null>(null)
  const [message, setMessage] = useState("")
  const launcher = useRef<HTMLDialogElement>(null)
  const prior = useRef<HTMLElement | null>(null)

  function href(target: Page, record = "", before = target === page ? view.before : "") {
    const query = new URLSearchParams({ since })
    if (scenario) query.set("preview", scenario)
    if (record) query.set("id", record)
    if (before) query.set("before", before)
    if (target === "traces") query.set("mode", mode)
    return "/" + target + "?" + query
  }

  function update(key: string, value: string) {
    params.set(key, value)
    router.history.push(url.pathname + "?" + params)
  }

  function close() {
    router.history.push(href(page))
    prior.current?.focus()
  }

  function act(action: Change["action"], row: Entry) {
    setChange({ action, row, key: crypto.randomUUID(), value: "" })
  }

  const search = () => launcher.current?.showModal()
  useHotkey("Mod+K", search)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(""), 3500)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <div
      className="flex h-dvh overflow-hidden bg-sidebar text-fg text-[13px] font-[450] tracking-[-.01em] [&_:is(a,button,summary,select)]:cursor-pointer [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-focus [&_:focus-visible]:-outline-offset-2 [&_select]:p-1 [&_select]:rounded-md [&_select]:text-fg-muted [&_select:hover]:bg-hover [&_option]:bg-panel [&_option]:text-fg"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !change && !launcher.current?.open) {
          if (mobile) setMobile(false)
          else if (id) close()
        }
      }}
      onClick={(event) => {
        const anchor = event.target instanceof Element ? event.target.closest("a") : null
        if (
          !anchor || anchor.origin !== location.origin || event.defaultPrevented || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey
        ) return
        event.preventDefault()
        if (anchor.hasAttribute("data-record")) prior.current = anchor
        launcher.current?.close()
        router.history.push(anchor.pathname + anchor.search)
      }}
    >
      <Navigation
        open={mobile}
        close={() => setMobile(false)}
        page={page}
        href={href}
        search={search}
        preview={!!scenario}
      />
      <main
        className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg md:my-2 md:mr-2 md:rounded-xl md:border md:border-hairline md:shadow-sm"
        inert={mobile}
      >
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-hairline pl-[22px] pr-4 max-md:px-2 max-md:[&>svg]:hidden [&>svg]:text-fg-muted [&_h1]:font-[520] [&_h1]:truncate [&_a]:text-fg-muted [&_a]:text-xs">
          <button
            className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink md:hidden"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <MenuIcon size={17} />
          </button>
          <Icon size={16} />
          <h1>{name}</h1>
          {page === "traces" && id && <a href={href("traces")}>All traces</a>}
          <div className="ml-auto flex items-center gap-1 text-xs">
            {page === "inbox" && rows.some((row) => row.status === "Unread") && (
              <Button size="sm" variant="ghost" onClick={() => act("readAll", { name: "Inbox" })}>
                Mark all as read
              </Button>
            )}
            {page === "settings" && (
              <>
                <Button size="sm" variant="ghost" onClick={() => act("clear", { name: "Default rule" })}>Reset</Button>
                <Button size="sm" onClick={() => act("quiet", { name: "Default rule" })}>Quiet hours</Button>
              </>
            )}
            {page === "budgets" && (
              <Button size="sm" onClick={() => act("budget", { name: "All applications" })}>Set limit</Button>
            )}
            {page === "traces" && !id && (
              <select aria-label="Trace type" value={mode} onChange={(e) => update("mode", e.target.value)}>
                <option value="slow">Slow</option>
                <option value="failures">Failed</option>
              </select>
            )}
            {["overview", "metrics", "logs", "errors", "database", "traces", "infrastructure"].includes(page) && (
              <select value={since} aria-label="Time range" onChange={(e) => update("since", e.target.value)}>
                {windows.map((w) => <option key={w}>{w}</option>)}
              </select>
            )}
            <button
              className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink"
              aria-label="Refresh"
              onClick={refresh}
            >
              <RefreshCwIcon size={14} />
            </button>
            <button
              className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink md:hidden"
              aria-label="Find page"
              onClick={search}
            >
              <Search size={16} />
            </button>
          </div>
        </header>
        {!scenario && <Watch origin={origin} refresh={refresh} />}
        <div className="relative flex min-h-0 flex-1">
          <section className="@container min-w-0 flex-1 overflow-auto" key={page + view.before}>
            {result._tag === "Initial" ?
              (
                <div
                  className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg"
                  role="status"
                >
                  Loading {name.toLowerCase()}…
                </div>
              ) :
              result._tag === "Failure" ?
              (
                <div
                  className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg"
                  role="alert"
                >
                  <Illustration name="Activity" />
                  <h2>{scenario === "offline" ? "You’re offline" : "Couldn’t load " + name.toLowerCase()}</h2>
                  <Button variant="secondary" onClick={refresh}>Try again</Button>
                </div>
              ) :
              (
                <>
                  {id && !selected && page !== "traces" && (
                    <div className="bg-panel px-[22px] py-2 text-xs text-fg-muted [&_a]:underline">
                      This item is outside the current list. <a href={href(page)}>Clear selection</a>
                    </div>
                  )}
                  <Collection view={view} href={href} rows={rows} name={name} />
                </>
              )}
          </section>
          {selected && (
            <Inspector key={id} view={view} row={selected} operator={operator} href={href} act={act} close={close} />
          )}
        </div>
      </main>
      <Launcher
        dialog={launcher}
        entries={[
          ...pages.map(([key, name, icon]) => ({ name, icon, href: href(key, "", "") })),
          ...rows.slice(0, 50).map((row) => ({ name: title(row), href: href(page, keyOf(row)) }))
        ]}
      />
      {change && (
        <Confirm
          operator={operator}
          change={change}
          preview={!!scenario}
          cancel={() => setChange(null)}
          complete={(receipt) => {
            setChange(null)
            if (
              change.action === "reconnect" && !scenario && Predicate.isObject(receipt) &&
              typeof receipt.url === "string"
            ) {
              location.assign(receipt.url)
              return
            }

            if (scenario) {
              refresh()
              if (selected) operator.detail(view).invalidate()
            }
            setMessage(scenario ? "Preview updated" : "Change saved")
            if (change.action === "retry" && Predicate.isObject(receipt) && typeof receipt.id === "string") {
              router.history.push(href("runs", receipt.id))
            }
          }}
        />
      )}
      {message && (
        <div className="fixed bottom-16 right-4 rounded-xl bg-popover px-4 py-3 shadow-menu" role="status">
          {message}
        </div>
      )}
    </div>
  )
}
