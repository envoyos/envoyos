/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */

import { Installed } from "@envoyos/api/Installations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Entry, keyOf, title, type View } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { ApplicationIntelligence } from "../../intelligence/components/ApplicationIntelligence.tsx"
import type { Page } from "../../shell/model/pages.ts"
import { ApplicationWorkloads } from "./ApplicationWorkloads.tsx"
import { InstallationPanel } from "./InstallationPanel.tsx"

type Link = (page: Page, id?: string) => string

/** @stability unstable */
export function ApplicationIdentity({ app, detail }: { app: Entry; detail?: string }) {
  const installed = Schema.is(Installed)(app.installation) ? app.installation : undefined
  const host = typeof app.host === "string" ? app.host : ""
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AppMark app={keyOf(app)} large />
      <div className="min-w-0">
        <h2 className="truncate font-semibold text-sm">
          {detail
            ? <a data-record="" href={detail} className="after:absolute after:inset-0 after:rounded-xl">{title(app)}</a>
            : title(app)}
        </h2>
        <p className="truncate text-xs text-fg-muted">
          {installed && (!installed.web || installed.status !== "active" || !installed.healthy) ? host : host
            ? (
              <a
                className="relative hover:text-fg hover:underline underline-offset-2"
                href={installed?.origin ?? "https://" + host}
                target="_blank"
                rel="noopener noreferrer"
              >
                {host}
              </a>
            )
            : keyOf(app)}
        </p>
      </div>
    </div>
  )
}

interface Props {
  app: Entry
  view: View
  href: Link
  operator: ReturnType<typeof bind>
}

/**
 * Related collections share the operator’s grant and refresh keys.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationScreen(props: Props) {
  const { app } = props
  const [intelligence, setIntelligence] = useState(false)
  return (
    <article className="mx-auto grid max-w-5xl gap-5 px-4 pt-7 pb-20 @min-[640px]:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <ApplicationIdentity app={app} />
        <div className="ml-auto flex items-center gap-4">
          <nav className="flex gap-4 text-xs font-medium text-fg-muted [&_a:hover]:text-fg">
            {(["logs", "traces"] as const).map((page) => (
              <a key={page} className="capitalize" href={props.href(page) + "&app=" + encodeURIComponent(keyOf(app))}>
                {page}
              </a>
            ))}
          </nav>
          <Status row={app} />
        </div>
      </header>
      <div className="flex gap-1">
        <Button
          size="sm"
          aria-pressed={!intelligence}
          variant={intelligence ? "ghost" : "secondary"}
          onClick={() => setIntelligence(false)}
        >
          Overview
        </Button>
        <Button
          size="sm"
          aria-pressed={intelligence}
          variant={intelligence ? "secondary" : "ghost"}
          onClick={() => setIntelligence(true)}
        >
          Intelligence
        </Button>
      </div>
      {intelligence ? <ApplicationIntelligence app={serviceApp(app).id} /> : (
        <>
          {Schema.is(Installed)(app.installation)
            ? <InstallationPanel key={app.installation.id} app={app.installation} audit={app.audit} />
            : <ApplicationWorkloads trace={(id) => props.href("traces", id)} key={keyOf(app)} app={app} />}
          <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
            <div className="grid min-w-0 gap-4">
              <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="runs" />
              <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="machines" />
            </div>
            <div className="grid min-w-0 gap-4">
              <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="schedules" />
              <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="events" />
            </div>
          </div>
        </>
      )}
    </article>
  )
}
