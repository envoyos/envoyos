/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */

import { AppMark } from "@envoyos/ui/app-label"
import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Entry, keyOf, title, type View } from "../../../lib/records.ts"
import { ApplicationIntelligence } from "../../intelligence/components/ApplicationIntelligence.tsx"
import type { Page } from "../../shell/model/pages.ts"

type Link = (page: Page, id?: string) => string

/** @stability unstable */
export function ApplicationIdentity({ app, detail }: { app: Entry; detail?: string }) {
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
          {host
            ? (
              <a
                className="relative hover:text-fg hover:underline underline-offset-2"
                href={"https://" + host}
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

function Capabilities({ app }: { app: Entry }) {
  if (!Array.isArray(app.capabilities) || !app.capabilities.length) return null

  return (
    <div className="flex flex-wrap gap-1.5">
      {app.capabilities.map((item) => (
        <span key={item} className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-muted capitalize wrap-anywhere">
          {item}
        </span>
      ))}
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
      {intelligence ? <ApplicationIntelligence app={keyOf(app)} /> : (
        <>
          <Capabilities app={app} />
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
