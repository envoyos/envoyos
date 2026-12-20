/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */

import { useQuery } from "@envoyos/react/Requests"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, RocketIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useRouterState } from "@tanstack/react-router"
import { useLayoutEffect, useRef } from "react"

import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Entry, humanize, keyOf, type View } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { ApplicationAccounts } from "../../connections/components/ApplicationAccounts.tsx"
import { ApplicationIntelligence } from "../../intelligence/components/ApplicationIntelligence.tsx"
import type { Page } from "../../shell/model/pages.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"
import { ApplicationHost } from "./ApplicationHost.tsx"
import { ApplicationIdentity } from "./ApplicationIdentity.tsx"
import { ApplicationWorkloads } from "./ApplicationWorkloads.tsx"
import { InstallationHistory } from "./InstallationHistory.tsx"
import { InstallationPanel } from "./InstallationPanel.tsx"

type Link = (page: Page, id?: string) => string

interface Props {
  app: Entry
  view: View
  href: Link
  operator: ReturnType<typeof bind>
}

const tabs = ["Overview", "Deployments", "Resources", "Intelligence", "Settings"] as const

const observability = [pageInfo("metrics"), pageInfo("logs"), pageInfo("traces")]

function HostRelease({ view, href, operator }: Props) {
  const { result, refresh } = useQuery(operator.list({ ...view, page: "deployments", id: "", before: "" }))
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2">
        Couldn’t load the host release.
        <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
      </div>
    )
  }
  const loading = result._tag === "Initial"
  const release = loading ? { version: "0.0.0", revision: "0000000" } : result.value[0]
  if (!release) return <span>Unavailable</span>
  const version = String(release.version).replace(/^v/, "")
  const revision = String(release.revision)
  return (
    <Skeleton loading={loading} label="Loading host release">
      <a
        className="focus-ring inline-flex max-w-full flex-wrap items-center gap-2 hover:underline"
        aria-label={`View host release v${version}, revision ${revision.slice(0, 8)}`}
        href={href("deployments", keyOf(release))}
      >
        v{version}
        <code className="text-xs text-fg-muted" title={revision}>{revision.slice(0, 8)}</code>
        <ArrowUpRight size={13} />
      </a>
    </Skeleton>
  )
}

function ApplicationRelease(props: Props) {
  const { app, href, operator } = props
  const { slug, installation } = serviceApp(app)
  const version = typeof app.version === "string" ? app.version.replace(/^v/, "") : ""
  const capabilities = !installation && Array.isArray(app.capabilities) ? app.capabilities.map(String) : []
  const showHost = !installation && !!version
  return (
    <>
      <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-panel/50 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-field text-fg-muted">
              <RocketIcon size={20} />
            </span>
            <div>
              <h3 className="text-xs text-fg-muted">{version ? "Current release" : "Host release"}</h3>
              <div className="text-base font-medium text-ink wrap-anywhere">
                {version ? "v" + version : <HostRelease {...props} />}
              </div>
            </div>
          </div>
          <a href={href("updates")} className={buttonVariants({ variant: "secondary" })}>
            Review updates <ArrowUpRight />
          </a>
        </header>
        {(installation || showHost || capabilities.length > 0) && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-t border-hairline p-4 text-xs wrap-anywhere [&_dt]:text-fg-muted">
            {installation && (
              <>
                <dt>Publisher</dt>
                <dd>{installation.publisher}</dd>
                <dt>Revision</dt>
                <dd>{installation.revision}</dd>
              </>
            )}
            {showHost && (
              <>
                <dt>Host release</dt>
                <dd>
                  <HostRelease {...props} />
                </dd>
              </>
            )}
            {capabilities.length > 0 && (
              <>
                <dt>Capabilities</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {capabilities.map((capability) => (
                    <span key={capability} title={capability} className="rounded-md bg-field px-2 py-1">
                      {humanize(capability)}
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        )}
      </section>
      {installation && (
        <InstallationHistory id={installation.id} slug={slug} audit={app.audit} preview={operator.preview} />
      )}
    </>
  )
}

/**
 * Every app view has a direct link and keeps the same installation selected.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationScreen(props: Props) {
  const { app, href, operator } = props
  const { slug, id, installation } = serviceApp(app)
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("tab") })
  const tab = tabs.find((label) => label.toLowerCase() === requested) ?? "Overview"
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
  const match = (row: Entry) => row.app === slug
  const workloads = (
    <ApplicationWorkloads settings={tab === "Settings"} trace={(key) => href("traces", key)} key={slug} app={app} />
  )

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
        {tabs.map((label) => (
          <a
            key={label}
            aria-current={tab === label ? "page" : undefined}
            href={href("applications", slug) + (label === "Overview" ? "" : "&tab=" + label.toLowerCase())}
            ref={tab === label ? selectedTab : undefined}
            className="focus-ring shrink-0 rounded-full px-3 py-2 font-medium text-fg-muted transition-colors duration-150 hover:bg-hover aria-[current]:bg-selected aria-[current]:text-ink"
          >
            {label}
          </a>
        ))}
      </nav>
      {tab === "Overview" && installation?.status === "active" && installation.healthy &&
        !!installation.connections?.length && <ApplicationAccounts key={installation.id} app={installation} />}
      {tab === "Overview" && (
        <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
          <RelatedActivity {...props} match={match} page="runs" />
          <div className="grid min-w-0 gap-4">
            <RelatedActivity {...props} match={match} page="events" />
            <RelatedActivity {...props} match={match} page="schedules" />
            <RelatedActivity {...props} match={match} page="machines" />
          </div>
        </div>
      )}
      {tab === "Deployments" && <ApplicationRelease {...props} />}
      {tab === "Resources" && workloads}
      {tab === "Intelligence" && <ApplicationIntelligence app={id} />}
      {tab === "Settings" && (installation ?
        (
          <>
            <InstallationPanel key={id} app={installation} />
            {!operator.preview && <ApplicationHost key={"host-" + id} installationId={id} />}
          </>
        ) :
        workloads)}
    </article>
  )
}
