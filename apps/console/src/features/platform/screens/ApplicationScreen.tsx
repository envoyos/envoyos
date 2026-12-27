/**
 * One app's header and tabs. Each tab is its own route under `/applications/$appId`.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenuItem, DropdownMenuSeparator } from "@envoyos/ui/dropdown-menu"
import { Navigate, Outlet, useLocation, useParams } from "@tanstack/react-router"
import { useLayoutEffect, useRef, useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useRecordName } from "../../../hooks/useRecordName.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"
import { applicationAtom } from "../atoms/applications.ts"
import { AppMenu, OpenApp } from "../components/AppActions.tsx"
import { ApplicationIdentity } from "../components/ApplicationIdentity.tsx"
import { ApplicationsSkeleton } from "../components/ApplicationsSkeleton.tsx"
import { HostNotices } from "../components/HostNotices.tsx"
import { ApplicationState } from "../components/RecordLabels.tsx"
import { RestoreNotices } from "../components/RestoreStatus.tsx"
import { HostRequestsProvider, useHostRequests } from "../hooks/useHostRequests.ts"
import type { ApplicationRow } from "../model/application.ts"
import { listedApplication, managedApp } from "../model/listedApplication.ts"
import { applicationTab, applicationTabs } from "../model/tabs.ts"

const observability = [pageInfo("logs"), pageInfo("traces"), pageInfo("metrics")]

/**
 * The app layout route. A slug that matches no app shows a not-found state.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationScreen() {
  const { appId } = useParams({ from: "/_app/applications/$appId" })

  return (
    <QueryState atom={applicationAtom(appId)} name="application" pending={<ApplicationsSkeleton />}>
      {(app) => <Known key={appId} app={app} />}
    </QueryState>
  )
}

// An app that was here a moment ago was just uninstalled, so the owner goes back to the list.
function Known({ app }: { app: ApplicationRow | undefined }) {
  const { href } = useScreen()
  const [present] = useState(!!app)
  if (app) return <Application app={app} />
  if (present) return <Navigate to="/applications" search replace />

  return (
    <NotFound
      title="We couldn’t find this app"
      description="It may have been uninstalled, or the link is incomplete."
      back={{ href: href("applications"), label: "Back to apps" }}
    />
  )
}

function Tabs({ app }: { app: ApplicationRow }) {
  const { href } = useScreen()
  const tab = useLocation({ select: (location) => location.pathname.split("/")[3] ?? "" })
  const selectedTab = useRef<HTMLAnchorElement>(null)
  useLayoutEffect(() => {
    const link = selectedTab.current
    const nav = link?.parentElement
    if (!link || !nav) return

    const left = link.offsetLeft
    const right = left + link.offsetWidth
    if (left < nav.scrollLeft) nav.scrollLeft = left
    else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth
  }, [tab])

  return (
    <nav
      aria-label="Application views"
      className="relative flex gap-1 overflow-x-auto border-b border-hairline pb-2 text-xs [scrollbar-width:thin]"
    >
      {applicationTabs.map(([label, path]) => (
        <a
          key={label}
          aria-current={tab === path ? "page" : undefined}
          href={applicationTab(href, app.id, path)}
          ref={tab === path ? selectedTab : undefined}
          className="focus-ring shrink-0 rounded-full px-3 py-1.5 font-medium text-fg-muted transition-colors duration-150 hover:bg-hover aria-[current]:bg-selected aria-[current]:text-ink"
        >
          {label}
        </a>
      ))}
    </nav>
  )
}

function Application({ app }: { app: ApplicationRow }) {
  const { href } = useScreen()
  useRecordName(app.name)
  const requests = useHostRequests()
  const { host, last } = requests
  const managed = managedApp(host, app)

  return (
    <HostRequestsProvider value={requests}>
      <article className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-3 pt-5 pb-20 @min-[720px]:px-[22px]">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <ApplicationIdentity app={app} />
          <div className="@max-[519px]:order-last @max-[519px]:w-full">
            <ApplicationState row={listedApplication(app, host, last)} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <AppMenu app={app} managed={managed} requests={requests}>
              {observability.map(([page, label, Icon]) => (
                <DropdownMenuItem key={page} icon={<Icon />} render={<a href={href(page)} />}>{label}</DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </AppMenu>
            <OpenApp app={app} managed={managed} requests={requests} primary />
          </div>
        </header>
        <Tabs app={app} />
        <HostNotices requests={requests} />
        {host && managed && <RestoreNotices host={host} requests={requests} app={managed.id} />}
        <Outlet />
      </article>
    </HostRequestsProvider>
  )
}
