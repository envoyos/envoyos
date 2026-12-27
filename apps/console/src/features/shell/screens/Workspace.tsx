/**
 * URL-owned selection, time range and filters survive browser navigation.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { Launcher, type LauncherHandle } from "@envoyos/react-host/Launcher"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { launchMark, useAtomValue } from "@envoyos/react/Runtime"
import { IconButton } from "@envoyos/ui/icon-button"
import { PanelLeftIcon } from "@envoyos/ui/icons"
import { SidebarProvider } from "@envoyos/ui/sidebar"
import { useHotkey } from "@tanstack/react-hotkeys"
import { Outlet, useRouter, useRouterState } from "@tanstack/react-router"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"

import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import type { bind } from "../../../lib/atomRegistry.ts"
import { refreshPreloaded } from "../../../lib/preload.ts"
import { parseRoute } from "../../../lib/routeView.ts"
import { ScreenContext, type ToastAction } from "../../../providers/ScreenContext.tsx"
import { unreadAtom } from "../../activity/atoms/inbox.ts"
import { providersAtom } from "../../intelligence/atoms/providers.ts"
import { LiveUpdates } from "../components/LiveUpdates.tsx"
import { Navigation, OpenNavigation } from "../components/Navigation.tsx"
import { PageActions } from "../components/PageActions.tsx"
import { SectionHeading } from "../components/SectionHeading.tsx"
import { SectionTabs } from "../components/SectionTabs.tsx"
import { useSidebar } from "../hooks/useSidebar.ts"
import { favorite } from "../model/favorites.ts"
import { linksFor } from "../model/links.ts"
import { pageDefinitions, pages } from "../model/pages.ts"
import { parentOf, sectionOf, settingsPages, workspaceArea, workspaceLinks } from "../model/sidebar.ts"

// The toaster and its store load with the first message, which keeps them out of the landing chunks.
const Toaster = lazy(() => import("@envoyos/ui/toast").then(({ Toaster }) => ({ default: Toaster })))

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
 * The signed-in shell. It subscribes to the live stream in both modes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Workspace(
  { operator, scenario }: { operator: ReturnType<typeof bind>; scenario: string | null }
) {
  useEffect(() => {
    launchMark("navigation")
    launchMark("useful")
  }, [])

  const router = useRouter()
  const current = useRouterState({ select: (state) => state.location.href })
  const route = useRouterState({ select: (state) => state.matches.at(-1)?.staticData })
  const loaderData = useRouterState({ select: (state) => state.matches.at(-1)?.loaderData })
  const { url, params, page, name, view } = parseRoute(current, route?.page ?? "overview")
  const { since, id, mode } = view
  const refresh = () => refreshPreloaded(operator.runtime.registry, loaderData)

  const providers = useAtomValue(providersAtom)
  const unread = AsyncResult.getOrElse(useAtomValue(unreadAtom), () => 0)
  const intelligence = providers._tag === "Success" && !providers.value.length ? "providers" : "usage"
  const { available, identities } = useInstalledApps()
  const [rail, setRail] = usePreference(
    scenario ? "console.demo.rail" : "console.rail",
    installation?.defaults?.sidebar ?? "open"
  )
  const collapsed = rail === "closed"
  const [toasting, setToasting] = useState(false)
  const [record, nameRecord] = useState<string>()
  const launcher = useRef<LauncherHandle>(null)
  const intent = useRef<{ anchor: HTMLAnchorElement; timer: ReturnType<typeof setTimeout> }>(undefined)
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

  const detailRoute = !!id && !!route?.detailPage
  const scopedApp = pageDefinitions[page].appInPlace ? "" : view.app ?? ""
  // Most details open over their inert list, which stays mounted so Escape returns focus to the record and the grid
  // keeps its layout.
  const replacesList = !!pageDefinitions[page].recordReplacesList
  const heading = detailRoute ? record ?? (route?.recordHeading ? id : undefined) : undefined
  const area = workspaceArea(page, params)
  const currentPin = favorite(view, params, heading)
  const [parent, sectionName] = parentOf(page)
  const sectionTitle = view.area === "delivery"
    ? "Delivery rules"
    : workspaceLinks.find(([key]) => key === area)?.[1] ?? sectionName

  useEffect(() => {
    const brand = installation?.apps.console
    const definition = pageDefinitions[page]
    const description = definition.title === "brand"
      ? brand?.seoDescription ?? brand?.description ?? definition.description
      : definition.description
    document.title = definition.title === "brand"
      ? brand?.seoTitle ?? name
      : detailRoute && route?.title
      ? route.title
      : definition.title === "area"
      ? sectionTitle
      : name
    document.querySelector("meta[name=\"description\"]")?.setAttribute("content", description)
    document.querySelector("meta[property=\"og:title\"]")?.setAttribute("content", document.title)
    document.querySelector("meta[property=\"og:description\"]")?.setAttribute("content", description)
  }, [page, name, detailRoute, route?.title, sectionTitle])

  const search = () => launcher.current?.showModal()
  useHotkey("Mod+K", search)

  // A toast with an action, such as Undo, stays longer so the owner can reach it.
  const notify = useCallback((message: string, action?: ToastAction) => {
    setToasting(true)
    import("@envoyos/ui/toast").then(
      ({ toast }) =>
        toast(message, action && { duration: 8000, action: { label: action.label, onAction: action.run } }),
      reportError
    )
  }, [])

  return (
    <ScreenContext
      value={{
        operator,
        view,
        href,
        name,
        close,
        nameRecord,
        notify
      }}
    >
      <AppIdentities value={identities}>
        <SidebarProvider
          open={!collapsed}
          onOpenChange={(open) => setRail(open ? "open" : "closed")}
          className="h-dvh overflow-hidden text-fg text-[13px] font-[450] tracking-[-.01em] [&_:is(a,button,summary,select)]:cursor-pointer"
          onKeyDown={(event) => {
            if (
              event.defaultPrevented || document.querySelector("dialog[open]") ||
              (event.target instanceof Element && event.target.closest("[role=\"menu\"]"))
            ) {
              return
            }
            if (event.key === "Escape" && !launcher.current?.open && id) close()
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
            launcher.current?.close()
            router.history.push(anchor.pathname + anchor.search + anchor.hash)
          }}
        >
          <LiveUpdates principal={operator.runtime.scope.principal} />
          <Navigation
            sidebar={sidebar}
            collapsed={collapsed}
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
          >
            <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-hairline pl-[22px] pr-4 py-1 max-md:px-2 max-md:[&>svg]:hidden [&>svg]:text-fg-muted [&_h1]:font-[520] [&_h1]:truncate">
              <OpenNavigation />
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
                heading={heading && (route?.title ?? heading)}
                href={href}
                titled={!!record}
                close={close}
              />
              <PageActions collapsed={collapsed} search={search} refresh={refresh} update={update} />
            </header>
            {!detailRoute && <SectionTabs page={page} href={href} params={params} />}
            <div className="relative flex min-h-0 flex-1">
              <section
                className="console-page @container isolate min-w-0 flex-1 overflow-auto [scrollbar-gutter:stable_both-edges]"
                key={page + (view.inbox ?? "") + view.before + since + (view.level ?? "") + mode + scopedApp +
                  (replacesList ? id : "")}
              >
                <Outlet />
              </section>
            </div>
          </main>
          <Launcher
            dialog={launcher}
            label="Search Console"
            placeholder="Search pages, apps and records…"
            empty={(query) => "No matches for “" + query + "”. Try a page name or a run ID."}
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
              }))
            ]}
          />
          {toasting && (
            <Suspense>
              {/* Clears the preview panel's button in the same corner. */}
              <Toaster className="data-[side=bottom]:bottom-16" />
            </Suspense>
          )}
        </SidebarProvider>
      </AppIdentities>
    </ScreenContext>
  )
}
