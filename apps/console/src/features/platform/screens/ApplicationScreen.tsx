/**
 * One app's header and tabs. Each tab is its own route under `/applications/$appId`.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { IllustrationProjects } from "@envoyos/ui/illustrations/workspace"
import { Outlet, useLocation, useParams } from "@tanstack/react-router"
import { useLayoutEffect, useRef } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"
import { applicationAtom } from "../atoms/applications.ts"
import { ApplicationIdentity } from "../components/ApplicationIdentity.tsx"
import { ApplicationsSkeleton } from "../components/ApplicationsSkeleton.tsx"
import type { ApplicationRow } from "../model/application.ts"

const tabs = [
  ["Overview", ""],
  ["Deployments", "deployments"],
  ["Resources", "resources"],
  ["Intelligence", "intelligence"],
  ["Settings", "settings"]
] as const

const observability = [pageInfo("metrics"), pageInfo("logs"), pageInfo("traces")]

/**
 * The link to one tab of an app, keeping the shell's query string.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function tabHref(app: string, href: ReturnType<typeof useScreen>["href"], tab: string) {
  const [path = "", query] = href("applications", app).split("?")

  return path + (tab ? "/" + tab : "") + (query ? "?" + query : "")
}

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
      {(app) => app ? <Application app={app} /> : <Missing />}
    </QueryState>
  )
}

function Missing() {
  const { href } = useScreen()

  return (
    <section className="grid min-h-[min(45dvh,24rem)] content-center justify-items-center gap-3 p-5 text-center text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
      <IllustrationProjects />
      <h2>App not found</h2>
      <p className="max-w-sm text-xs leading-relaxed">
        It may have been uninstalled, or the link is incomplete. Check the list of apps.
      </p>
      <a href={href("applications")} className="text-xs text-accent hover:underline">Back to applications</a>
    </section>
  )
}

function Application({ app }: { app: ApplicationRow }) {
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
    <article className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-3 pt-5 pb-20 @min-[720px]:px-[22px]">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @min-[680px]:grid-cols-[minmax(0,1fr)_auto_auto]">
        <ApplicationIdentity app={app} />
        <Status row={app} />
        <div className="col-span-full flex flex-wrap gap-2 @min-[680px]:col-span-1">
          {observability.map(([page, label, Icon]) => (
            <a
              key={page}
              aria-label={"View " + page}
              className={buttonVariants({ variant: "secondary" })}
              href={href(page)}
            >
              <Icon /> {label}
            </a>
          ))}
        </div>
      </header>
      <nav
        aria-label="Application views"
        className="relative flex gap-1 overflow-x-auto border-b border-hairline pb-2 text-xs [scrollbar-width:thin]"
      >
        {tabs.map(([label, path]) => (
          <a
            key={label}
            aria-current={tab === path ? "page" : undefined}
            href={tabHref(app.id, href, path)}
            ref={tab === path ? selectedTab : undefined}
            className="focus-ring shrink-0 rounded-full px-3 py-2 font-medium text-fg-muted transition-colors duration-150 hover:bg-hover aria-[current]:bg-selected aria-[current]:text-ink"
          >
            {label}
          </a>
        ))}
      </nav>
      <Outlet />
    </article>
  )
}
