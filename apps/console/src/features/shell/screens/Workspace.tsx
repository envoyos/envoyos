/**
 * URL-owned selection, time range and filters survive browser navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { Launcher, type LauncherHandle } from "@envoyos/react-host/Launcher"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { useQuery } from "@envoyos/react/Requests"
import { launchMark } from "@envoyos/react/Runtime"
import { IconButton } from "@envoyos/ui/icon-button"
import { MenuIcon, PanelLeftIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useHotkey } from "@tanstack/react-hotkeys"
import { Outlet, useRouter, useRouterState } from "@tanstack/react-router"
import { Option, Predicate } from "effect"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { useMachineRows } from "../../platform/components/MachineIdentity.tsx"

import { LoadFailure } from "../../../components/LoadFailure.tsx"
import { RefreshFailed } from "../../../components/RefreshFailed.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Change, receipts } from "../../../lib/recordActions.ts"
import { type Entry, keyOf, recordName, title } from "../../../lib/records.ts"
import { ScreenContext } from "../../../providers/ScreenContext.tsx"
import { LiveUpdates } from "../components/LiveUpdates.tsx"
import { Navigation } from "../components/Navigation.tsx"
import { PageActions } from "../components/PageActions.tsx"
import { InspectorSkeleton, PageSkeleton } from "../components/PageSkeleton.tsx"
import { OpeningWorkspace } from "../components/ScreenState.tsx"
import { SectionHeading } from "../components/SectionHeading.tsx"
import { SectionTabs } from "../components/SectionTabs.tsx"
import { useSidebar } from "../hooks/useSidebar.ts"
import { descriptions } from "../model/descriptions.ts"
import { favorite } from "../model/favorites.ts"
import { linksFor } from "../model/links.ts"
import { pages } from "../model/pages.ts"
import { parentOf, sectionOf, settingsPages, workspaceArea, workspaceLinks } from "../model/sidebar.ts"

import { refreshPreloaded } from "../../../lib/preload.ts"
import { collectionOnly, listView, parseRoute, unreadView } from "../../../lib/routeView.ts"

const Inspector = lazy(() =>
  import("../../../components/Inspector.tsx").then(({ Inspector }) => ({ default: Inspector }))
)
const LegacyConfirm = lazy(() =>
  import("../../../components/LegacyConfirm.tsx").then(({ LegacyConfirm }) => ({ default: LegacyConfirm }))
)

// Same-origin links the shell routes itself. Hash links, new tabs and downloads stay with the browser.
function internalAnchor(target: EventTarget | null) {
  const anchor = target instanceof Element ? target.closest("a") : null
  if (
    !anchor || anchor.getAttribute("href")?.startsWith("#") || anchor.target ||
    anchor.hasAttribute("download") || anchor.origin !== location.origin
  ) return null

  return anchor
}

/**
 * Only live mounts subscribe to the operator stream.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Workspace(
  { operator, scenario }: { operator: ReturnType<typeof bind>; scenario: string | null }
) {
  useEffect(() => {
    launchMark("navigation")
  }, [])
  const router = useRouter()
  const current = useRouterState({ select: (s) => s.location.href })
  const route = useRouterState({ select: (state) => state.matches.at(-1)?.staticData })
  const loaderData = useRouterState({ select: (state) => state.matches.at(-1)?.loaderData })
  const { url, params, page, name, view } = parseRoute(current, route?.page ?? "overview")
  const { since, id, mode } = view
  const list = listView(view)
  const owned = !!route?.ownsData
  const { result, refresh: refreshPage } = useQuery(owned ? operator.idle : operator.list(list))
  const refresh = owned ? () => refreshPreloaded(operator.runtime.registry, loaderData) : refreshPage
  const [opening, setOpening] = useState(true)
  useEffect(() => {
    if (result._tag !== "Initial") setOpening(false)
  }, [result._tag])
  useEffect(() => {
    if (result._tag === "Success") launchMark("useful")
  }, [result])

  const initial = { id: "", before: "", mode: "all", since: "1h" } as const
  const providers = useQuery(operator.list({ ...initial, page: "providers" })).result
  const inbox = useQuery(operator.list(unreadView)).result
  const unread = inbox._tag === "Success" ? Number(inbox.value[0]?.count ?? 0) : 0
  const intelligence = providers._tag === "Success" && !providers.value.length ? "providers" : "usage"
  const { available, identities } = useInstalledApps(operator)
  const loaded = AsyncResult.value(result)
  const records = Option.getOrElse(loaded, () => [])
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
  const launcher = useRef<LauncherHandle>(null)
  const intent = useRef<{ anchor: HTMLAnchorElement; timer: ReturnType<typeof setTimeout> }>(undefined)
  const navigation = useRef<HTMLButtonElement>(null)
  const prior = useRef<HTMLElement | null>(null)

  const href = linksFor(view, params, scenario)
  const sidebar = useSidebar(!!scenario, href)

  function update(key: string, value: string) {
    if (value) params.set(key, value)
    else params.delete(key)
    router.history.push(url.pathname + "?" + params)
  }

  function close() {
    router.history.push(href(page))
    requestAnimationFrame(() => prior.current?.focus({ preventScroll: true }))
  }

  // Navigation happens in the click handler, so `<Link>` intent preloading never runs. Hover and focus start it here.
  // A click after a failed preload loads the route again and shows its own failure, so this only reports it.
  function preload(anchor: HTMLAnchorElement) {
    router.preloadRoute({ to: anchor.pathname, search: router.options.parseSearch(anchor.search) }).catch(reportError)
  }

  useEffect(() => () => clearTimeout(intent.current?.timer), [])

  function act(action: Change["action"], row: Entry) {
    setChange({ action, row, key: crypto.randomUUID(), value: "" })
  }

  const application = page === "applications" ? selected : undefined
  const fullPage = !!route?.detailPage
  const detailRoute = !!id && (page === "applications" || page === "traces" || fullPage)
  const inspecting = !!selected && !application && !fullPage
  const [overlay, setOverlay] = useState(() => matchMedia("(max-width: 980px)").matches)
  useEffect(() => {
    const narrow = matchMedia("(max-width: 980px)")
    const updateOverlay = () => setOverlay(narrow.matches)
    narrow.addEventListener("change", updateOverlay)
    return () => narrow.removeEventListener("change", updateOverlay)
  }, [])
  const heading = selected
    ? typeof selected.app === "string" && title(selected) === selected.app
      ? identities.get(selected.app)?.name ?? appName(selected.app)
      : recordName(page, selected)
    : page === "traces" && id
    ? id
    : undefined
  const area = workspaceArea(page, params)
  const currentPin = favorite(view, params, heading)
  const [parent, sectionName] = parentOf(page)
  const sectionTitle = view.area === "delivery"
    ? "Delivery rules"
    : workspaceLinks.find(([key]) => key === area)?.[1] ?? sectionName

  useEffect(() => {
    const brand = installation?.apps.console
    const description = page === "overview"
      ? brand?.seoDescription ?? brand?.description ?? descriptions[page]
      : descriptions[page]
    document.title = page === "overview"
      ? brand?.seoTitle ?? name
      : page === "traces" && id
      ? "Trace"
      : page === "settings"
      ? sectionTitle
      : name
    document.querySelector("meta[name=\"description\"]")?.setAttribute("content", description)
    document.querySelector("meta[property=\"og:title\"]")?.setAttribute("content", document.title)
    document.querySelector("meta[property=\"og:description\"]")?.setAttribute("content", description)
  }, [page, name, id, sectionTitle])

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

  if (opening && result._tag === "Initial") return <OpeningWorkspace collapsed={collapsed} />

  return (
    <ScreenContext
      value={{
        operator,
        view,
        rows,
        pending: result._tag === "Initial",
        selected,
        href,
        name,
        act,
        close,
        notify: setMessage
      }}
    >
      <AppIdentities value={identities}>
        <div
          className="flex h-dvh overflow-hidden bg-sidebar text-fg text-[13px] font-[450] tracking-[-.01em] [&_:is(a,button,summary,select)]:cursor-pointer"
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
          onPointerOver={(event) => {
            const anchor = internalAnchor(event.target)
            if (!anchor || intent.current?.anchor === anchor) return

            clearTimeout(intent.current?.timer)
            intent.current = { anchor, timer: setTimeout(() => preload(anchor), 50) }
          }}
          onPointerOut={(event) => {
            const anchor = intent.current?.anchor
            if (!anchor || (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget))) return

            clearTimeout(intent.current?.timer)
            intent.current = undefined
          }}
          onFocus={(event) => {
            const anchor = internalAnchor(event.target)
            if (anchor) preload(anchor)
          }}
          onClick={(event) => {
            const anchor = internalAnchor(event.target)
            if (
              !anchor || event.defaultPrevented || event.metaKey || event.ctrlKey ||
              event.shiftKey || event.altKey
            ) return
            event.preventDefault()
            if (anchor.hasAttribute("data-record")) prior.current = anchor
            setMobile(false)
            launcher.current?.close()
            router.history.push(anchor.pathname + anchor.search + anchor.hash)
          }}
        >
          {!operator.preview && <LiveUpdates principal={operator.runtime.scope.principal} />}
          <Navigation
            sidebar={sidebar}
            collapsed={collapsed}
            setCollapsed={(closed) => setRail(closed ? "closed" : "open")}
            open={mobile}
            close={() => setMobile(false)}
            page={page}
            href={href}
            search={search}
            preview={!!scenario}
            current={currentPin}
            area={area}
            intelligence={intelligence}
            unread={unread}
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
              <SectionHeading
                page={page}
                title={sectionTitle}
                parent={parent}
                heading={detailRoute && !heading && result._tag === "Initial"
                  ? <SkeletonBox width={100} height={13} />
                  : heading}
                href={href}
              />
              <PageActions collapsed={collapsed} search={search} refresh={refresh} update={update} />
            </header>
            {!detailRoute && <SectionTabs page={page} href={href} params={params} />}
            <div className="relative flex min-h-0 flex-1">
              <section
                inert={overlay && inspecting}
                className="console-page @container isolate min-w-0 flex-1 overflow-auto [scrollbar-gutter:stable]"
                key={page + (view.inbox ?? "") + view.before + since + (view.level ?? "") + mode + (list.app ?? "") +
                  (page === "traces" || page === "applications" ? id : "")}
              >
                {owned ? <Outlet /> : result._tag === "Initial" && page !== "overview" ?
                  <PageSkeleton detail={detailRoute} /> :
                  result._tag === "Failure" && Option.isNone(loaded) ?
                  <LoadFailure name={name} offline={scenario === "offline" || !navigator.onLine} retry={refresh} /> :
                  (
                    <>
                      {result._tag === "Failure" && <RefreshFailed retry={refresh} />}
                      {id && !selected && page !== "traces" && page !== "machines" && (
                        <div className="bg-panel px-[22px] py-2 text-xs text-fg-muted [&_a]:underline">
                          This item isn’t in the current results. <a href={href(page)}>Back to results</a>
                        </div>
                      )}
                      {(scenario === "stale" || scenario === "partial") && (
                        <div
                          role="status"
                          className="border-b border-hairline bg-warning/5 px-5 py-2 text-xs text-fg-muted"
                        >
                          {scenario === "stale"
                            ? "These results may be out of date."
                            : "Some results are missing. Refresh to try again."}
                        </div>
                      )}
                      <Outlet />
                    </>
                  )}
              </section>
              {inspecting && (
                <Suspense fallback={<InspectorSkeleton />}>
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
          <Launcher
            dialog={launcher}
            placeholder="Search pages, apps and records…"
            entries={[
              ...pages.map(([key, name, icon]) => ({
                name,
                icon,
                keywords: key.replaceAll("-", " "),
                section: settingsPages.has(key) ? "Settings" : sectionOf(key)[0],
                href: href(key, "", "")
              })),
              ...workspaceLinks.slice(1, 3).map(([key, name, icon]) => ({
                name,
                icon,
                section: "Workspace settings",
                href: href("settings") + "&area=" + key
              })),
              { name: "Delivery rules", section: "Notification settings", href: href("settings") + "&area=delivery" },
              { name: "Unread", section: "Inbox", href: href("inbox", "", "") + "&folder=unread" },
              ...sidebar.shortcuts.map(({ name, icon, href }) => ({ name, icon, href, section: "Favorites" })),
              ...available.map((app) => ({
                app: app.slug,
                name: app.name,
                href: scenario ? href("applications", app.slug) : app.origin
              })),
              ...(collectionOnly.has(page)
                ? []
                : rows.filter((row) => page !== "applications" || !row.installation).slice(0, 50)).map((row) => ({
                  name: recordName(page, row),
                  keywords: title(row),
                  href: page === "traces"
                    ? href(page, String(row.trace ?? id)) +
                      (id && row.span ? "&span=" + encodeURIComponent(String(row.span)) : "")
                    : href(page, keyOf(row))
                }))
            ]}
          />
          {change && (
            <Suspense fallback={<p className="sr-only" role="status">Opening…</p>}>
              <LegacyConfirm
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
                    if (change.action === "readAll") operator.list(unreadView).invalidate()
                    if (page === "providers") operator.list({ ...initial, page: "providers" }).invalidate()
                    refresh()
                    if (selected) operator.detail(view).invalidate()
                  }
                  setMessage(receipts[change.action] ?? "Change saved")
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
      </AppIdentities>
    </ScreenContext>
  )
}
