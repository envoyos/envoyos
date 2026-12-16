/**
 * URL-owned selection, time range and filters survive browser navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { useLaunch } from "@envoyos/react-host/Launch"
import { Launcher } from "@envoyos/react-host/Launcher"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { useQuery } from "@envoyos/react/Requests"
import { launchMark, useLive } from "@envoyos/react/Runtime"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/ui/breadcrumb"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { MenuIcon, PanelLeftIcon, RefreshCwIcon, Search } from "@envoyos/ui/icons"
import { Illustration } from "@envoyos/ui/illustration"
import { useHotkey } from "@tanstack/react-hotkeys"
import { Outlet, useRouter, useRouterState } from "@tanstack/react-router"
import { Predicate, Schema } from "effect"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { useMachineRows } from "../../platform/components/MachineIdentity.tsx"

import { ViewMenu } from "@envoyos/ui/filter-menu"
import type { Change } from "../../../lib/actions.ts"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Entry, keyOf, title } from "../../../lib/records.ts"
import { ScreenContext } from "../../../providers/ScreenContext.tsx"
import { TraceFilters } from "../../observability/components/TraceFilters.tsx"
import { Navigation } from "../components/Navigation.tsx"
import { descriptions } from "../model/descriptions.ts"
import { groups, type Page, pages } from "../model/pages.ts"

import { collectionOnly, listView, parseRoute, windows } from "../../../lib/view.ts"

const Inspector = lazy(() =>
  import("../../../components/Inspector.tsx").then(({ Inspector }) => ({ default: Inspector }))
)
const Confirm = lazy(() => import("../../../components/Confirm.tsx").then(({ Confirm }) => ({ default: Confirm })))

const detailRoutes = new Set<Page>([
  "deployments",
  "machines",
  "runs",
  "workflows",
  "schedules",
  "agent-runs",
  "storage",
  "accounts",
  "bindings",
  "devices",
  "incidents",
  "webhooks",
  "applications"
])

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
  useEffect(() => {
    launchMark("navigation")
  }, [])
  const launch = useLaunch()
  const router = useRouter()
  const current = useRouterState({ select: (s) => s.location.href })
  const route = useRouterState({ select: (state) => state.matches.at(-1)?.staticData })
  const { url, params, page, name, Icon, view } = parseRoute(current, route?.page ?? "overview")
  const { since, id, mode } = view
  const query = operator.list(listView(view))
  const { result, refresh } = useQuery(query)
  useEffect(() => {
    if (result._tag === "Success") launchMark("useful")
  }, [result])

  const applications = useQuery(operator.list({ ...listView(view), page: "applications", id: "", before: "" })).result
  const installed = applications._tag === "Success"
    ? applications.value.map((row) => row.installation).filter(Schema.is(Installed))
    : []
  const available = installed.filter((app) => app.web && app.status === "active" && app.healthy)
  const identities = new Map(
    installed.map(
      (app) => [app.slug, { name: app.name, origin: available.includes(app) ? app.origin : undefined, icon: app.icon }]
    )
  )
  const records = result._tag === "Success" ? result.value : []
  const machines = useMachineRows(page === "machines" ? records : [], operator.preview)
  const rows = page === "machines" ? machines : records
  const selected = id && page !== "traces" ? rows.find((row) => keyOf(row) === id) : undefined
  const [rail, setRail] = usePreference(
    scenario ? "console.demo.rail" : "console.rail",
    installation?.defaults?.sidebar ?? "open"
  )
  const collapsed = rail === "closed"
  const [mobile, setMobile] = useState(false)
  const [change, setChange] = useState<Change | null>(null)
  const [message, setMessage] = useState("")
  const launcher = useRef<HTMLDialogElement>(null)
  const navigation = useRef<HTMLButtonElement>(null)
  const prior = useRef<HTMLElement | null>(null)

  function href(target: Page, record = "", before = target === page ? view.before : "") {
    const query = new URLSearchParams({ since })
    if (scenario) query.set("preview", scenario)
    if (before) query.set("before", before)

    if (record && detailRoutes.has(target)) return "/" + target + "/" + encodeURIComponent(record) + "?" + query
    if ((target === "traces" || target === "logs") && view.app) query.set("app", view.app)
    if (target === "traces" && record) {
      query.set("mode", mode)
      return "/traces/" + encodeURIComponent(record) + "?" + query
    }
    if (target === "logs" && view.trace) query.set("trace", view.trace)
    if (target === "logs" && page === "logs") {
      if (view.level) query.set("level", view.level)
      else if (params.get("level") === "all") query.set("level", "all")
    }
    if (record) query.set("id", record)
    if (target === "traces") query.set("mode", mode)
    return "/" + target + "?" + query
  }

  function update(key: string, value: string) {
    if (value) params.set(key, value)
    else params.delete(key)
    if (key === "level" || key === "trace") params.delete("id")
    router.history.push(url.pathname + "?" + params)
  }

  function close() {
    router.history.push(href(page))
    requestAnimationFrame(() => prior.current?.focus({ preventScroll: true }))
  }

  function act(action: Change["action"], row: Entry) {
    setChange({ action, row, key: crypto.randomUUID(), value: "" })
  }

  const application = page === "applications" ? selected : undefined
  const fullPage = !!selected && !!route?.detailPage
  const heading = selected ? title(selected) : page === "traces" && id ? id : undefined
  const siblings = groups.find(([, items]) => items.some(([key]) => key === page))?.[1] ?? []

  useEffect(() => {
    const brand = installation?.apps.console
    const description = page === "overview"
      ? brand?.seoDescription ?? brand?.description ?? descriptions[page]
      : descriptions[page]
    document.title = page === "overview" ? brand?.seoTitle ?? name : page === "traces" && id ? "Trace" : name
    document.querySelector("meta[name=\"description\"]")?.setAttribute("content", description)
    document.querySelector("meta[property=\"og:title\"]")?.setAttribute("content", document.title)
    document.querySelector("meta[property=\"og:description\"]")?.setAttribute("content", description)
  }, [page, name, id])

  useEffect(() => {
    if (!mobile) return

    const desktop = window.matchMedia("(min-width: 768px)")
    const closeDrawer = () => setMobile(false)
    desktop.addEventListener("change", closeDrawer)

    return () => {
      desktop.removeEventListener("change", closeDrawer)
      if (!desktop.matches && !launcher.current?.open) navigation.current?.focus()
    }
  }, [mobile])

  const search = () => launcher.current?.showModal()
  useHotkey("Mod+K", search)
  useHotkey("Mod+B", () => {
    if (window.matchMedia("(min-width: 768px)").matches) setRail(collapsed ? "open" : "closed")
    else setMobile((visible) => !visible)
  })

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(""), 3500)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <div
      className="flex h-dvh overflow-hidden bg-sidebar text-fg text-[13px] font-[450] tracking-[-.01em] [&_:is(a,button,summary,select)]:cursor-pointer [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-focus [&_:focus-visible]:-outline-offset-2"
      onKeyDown={(event) => {
        if (
          event.defaultPrevented || document.querySelector("dialog[open]") ||
          (event.target instanceof Element && event.target.closest("[role=\"menu\"]"))
        ) {
          return
        }
        if (event.key === "Escape" && !change && !launcher.current?.open) {
          if (mobile) setMobile(false)
          else if (id) close()
        }
      }}
      onClick={(event) => {
        const anchor = event.target instanceof Element ? event.target.closest("a") : null
        if (
          !anchor || anchor.target || anchor.hasAttribute("download") || anchor.origin !== location.origin ||
          event.defaultPrevented || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey
        ) return
        event.preventDefault()
        if (anchor.hasAttribute("data-record")) prior.current = anchor
        setMobile(false)
        launcher.current?.close()
        router.history.push(anchor.pathname + anchor.search)
      }}
    >
      <Navigation
        collapsed={collapsed}
        setCollapsed={(closed) => setRail(closed ? "closed" : "open")}
        open={mobile}
        close={() => setMobile(false)}
        page={page}
        href={href}
        search={search}
        preview={!!scenario}
      />
      <main
        data-collapsed={collapsed}
        className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg md:my-2 md:mr-2 md:data-[collapsed=true]:ml-2 md:rounded-xl md:border md:border-hairline md:shadow-sm"
        inert={mobile}
      >
        <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-hairline pl-[22px] pr-4 py-1 max-md:px-2 max-md:[&>svg]:hidden [&>svg]:text-fg-muted [&_h1]:font-[520] [&_h1]:truncate">
          <IconButton
            className="md:hidden"
            ref={navigation}
            aria-expanded={mobile}
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <MenuIcon size={17} />
          </IconButton>
          <IconButton
            className="hidden md:grid"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            shortcut="mod+b"
            onClick={() => setRail(collapsed ? "open" : "closed")}
          >
            <PanelLeftIcon size={16} />
          </IconButton>
          <Icon size={16} />
          {heading ?
            (
              <Breadcrumb className="min-w-0">
                <BreadcrumbList className="flex-nowrap text-[13px]">
                  <BreadcrumbItem className="shrink-0">
                    <BreadcrumbLink href={href(page)}>{name}</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <h1>
                      <BreadcrumbPage className="block max-w-none">{heading}</BreadcrumbPage>
                    </h1>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            ) :
            <h1>{name}</h1>}
          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 text-xs">
            {page === "inbox" && !selected && rows.some((row) => row.status === "Unread") && (
              <Button size="sm" variant="ghost" onClick={() => act("readAll", { name: "Inbox" })}>
                Mark all as read
              </Button>
            )}
            {page === "logs" && view.trace && (
              <Button size="sm" variant="secondary" title={view.trace} onClick={() => update("trace", "")}>
                Trace {view.trace.slice(0, 8)} ×
              </Button>
            )}
            {page === "logs" && (
              <ViewMenu
                label="Minimum severity"
                value={view.level ?? "All levels"}
                options={["All levels", "info", "warning", "error"]}
                change={(value) => update("level", value === "All levels" ? "all" : value)}
              />
            )}
            {(page === "traces" && !id || page === "logs") && (
              <TraceFilters view={view} operator={operator} update={update} />
            )}
            {["overview", "metrics", "logs", "errors", "database", "traces", "infrastructure"].includes(page) && (
              <ViewMenu label="Time range" value={since} options={windows} change={(value) => update("since", value)} />
            )}
            <IconButton
              aria-label="Refresh"
              onClick={() => {
                if (page === "overview") launch?.refresh()
                refresh()
                if (selected && scenario) operator.detail(view).invalidate()
              }}
            >
              <RefreshCwIcon size={14} />
            </IconButton>
            <IconButton
              className={collapsed ? "" : "md:hidden"}
              aria-label="Find page"
              onClick={search}
            >
              <Search size={16} />
            </IconButton>
          </div>
        </header>
        {siblings.length > 1 && !selected && !id && (
          <nav
            aria-label="Related pages"
            className="flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-hairline px-3 py-1.5 text-xs [scrollbar-width:thin]"
          >
            {siblings.map(([key, label]) => (
              <a
                key={key}
                href={href(key)}
                aria-current={key === page ? "page" : undefined}
                ref={(node) => {
                  if (node && key === page) node.scrollIntoView({ inline: "nearest", block: "nearest" })
                }}
                className="inline-flex h-7 items-center rounded-full px-2.5 font-medium text-fg-muted hover:bg-hover hover:text-fg active:bg-pressed aria-[current]:bg-selected aria-[current]:text-ink"
              >
                {label}
              </a>
            ))}
          </nav>
        )}
        {!scenario && <Watch origin={origin} refresh={refresh} />}
        <div className="relative flex min-h-0 flex-1">
          <section
            className="@container isolate min-w-0 flex-1 overflow-auto"
            key={page + view.before + since + (view.level ?? "") + mode + (view.app ?? "") +
              (page === "traces" || page === "applications" ? id : "")}
          >
            {result._tag === "Initial" ?
              (
                <div
                  className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg"
                  role="status"
                >
                  <div className="flex w-[min(420px,75vw)] flex-col gap-4 motion-safe:animate-pulse" aria-hidden="true">
                    {["w-2/3", "w-full", "w-4/5"].map((width) => (
                      <div key={width} className={"h-3 rounded bg-field " + width} />
                    ))}
                  </div>
                  Loading {name.toLowerCase()}…
                </div>
              ) :
              result._tag === "Failure" ?
              (
                <div
                  className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg"
                  role="alert"
                >
                  <Illustration name={scenario === "offline" ? "Offline" : "Failed"} />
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
                  {(scenario === "stale" || scenario === "partial") && (
                    <div
                      role="status"
                      className="border-b border-hairline bg-warning/5 px-5 py-2 text-xs text-fg-muted"
                    >
                      {scenario === "stale" ? "Showing the last available snapshot." : "Some sources are unavailable."}
                    </div>
                  )}
                  <ScreenContext value={{ operator, view, rows, selected, href, name, act, close, notify: setMessage }}>
                    <AppIdentities value={identities}>
                      <Outlet />
                    </AppIdentities>
                  </ScreenContext>
                </>
              )}
          </section>
          {selected && !application && !fullPage && (
            <Suspense fallback={<p role="status">Opening…</p>}>
              <Inspector
                fullPage={false}
                key={id}
                view={view}
                row={selected}
                operator={operator}
                href={href}
                act={act}
                close={close}
              />
            </Suspense>
          )}
        </div>
      </main>
      <AppIdentities value={identities}>
        <Launcher
          dialog={launcher}
          entries={[
            ...pages.map(([key, name, icon]) => ({ name, icon, href: href(key, "", "") })),
            ...available.map((app) => ({
              app: app.slug,
              name: app.name,
              href: scenario ? href("applications", app.slug) : app.origin
            })),
            ...(collectionOnly.has(page)
              ? []
              : rows.filter((row) => page !== "applications" || !row.installation).slice(0, 50)).map((row) => ({
                name: title(row),
                href: page === "traces"
                  ? href(page, String(row.trace ?? id)) +
                    (id && row.span ? "&span=" + encodeURIComponent(String(row.span)) : "")
                  : href(page, keyOf(row))
              }))
          ]}
        />
      </AppIdentities>
      {change && (
        <Suspense fallback={<p role="status">Opening…</p>}>
          <Confirm
            operator={operator}
            change={change}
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
                if (page === "overview") launch?.refresh()
                refresh()
                if (selected) operator.detail(view).invalidate()
              }
              setMessage("Change saved")
              if (change.action === "retry" && Predicate.isObject(receipt) && typeof receipt.id === "string") {
                router.history.push(href("runs", receipt.id))
              }
            }}
          />
        </Suspense>
      )}
      {message && (
        <div
          className="popup-surface fixed bottom-16 right-4 max-w-[calc(100vw-2rem)] wrap-anywhere rounded-xl bg-popover px-4 py-3 shadow-menu"
          role="status"
        >
          {message}
        </div>
      )}
    </div>
  )
}
