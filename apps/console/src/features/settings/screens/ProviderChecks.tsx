/**
 * Show the result of each check separately from a pending configuration change.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"
import type { Page } from "../../shell/model/pages.ts"
import { HostSettings } from "../components/HostSettings.tsx"
import { providerNeedsAttention } from "../model/providerStatus.ts"

const links: Record<string, readonly [Page, string]> = {
  Database: ["database", "Database usage"],
  Inbox: ["inbox", "Open inbox"],
  Telegram: ["notifications", "Verify delivery"],
  Models: ["ai-access", "Set up access"],
  "Object storage": ["storage", "Usage and transfers"],
  Observability: ["logs", "View logs"],
  Cache: ["cache", "Inspect cache"],
  Backups: ["backups", "Check recovery"],
  Search: ["search", "Inspect index"],
  "Error reports": ["errors", "View errors"]
}

const sources: Record<string, string> = {
  "Object storage": "r2",
  Observability: "axiom",
  Cache: "services",
  Telegram: "telegram",
  Backups: "backup"
}

function state(row: Entry, validating: boolean) {
  if (validating || row.status === "Pending") return "Validating"
  if (row.status === "Off") return "Off"
  if (row.status === "Unavailable") return "Degraded"
  return providerNeedsAttention(row) ? "Blocked" : "Ready"
}

function Inventory({ host }: { host?: typeof Agent.Type }) {
  const { rows, href, operator, view } = useScreen()
  const [issues, setIssues] = useState(false)
  const failed = rows.filter(providerNeedsAttention)
  const revision = host?.providers?.revision
  const previous = useRef(revision)
  useEffect(() => {
    const changed = previous.current !== undefined && previous.current !== revision
    previous.current = revision
    if (changed) operator.list(view).invalidate()
  }, [revision, operator, view])

  return (
    <>
      <header className="flex items-center gap-2 flex-wrap">
        <div className="mr-auto">
          <h2 className="font-medium">Shared services</h2>
          <p className="mt-1 text-xs text-fg-muted">Checks use saved settings. No model calls or messages are sent.</p>
        </div>
        <Button
          variant={issues ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={issues}
          onClick={() => setIssues(!issues)}
        >
          Needs attention ({failed.length})
        </Button>
        <Button variant="secondary" size="sm" onClick={() => operator.list(view).invalidate()}>Check again</Button>
      </header>
      <ul className="rounded-lg border border-hairline divide-y divide-hairline">
        {(issues ? failed : rows).map((row) => {
          const name = String(row.name)
          const source = sources[name]
          const receipt = source && host?.history.find((item) => item.action.split(" ")[1] === source)
          const label = state(row, !!receipt && receipt.phase === "running")
          const link = links[name]
          const apps = Array.isArray(row.apps) ? row.apps.join(", ") : ""
          return (
            <li
              key={name}
              className="grid wrap-anywhere gap-x-5 gap-y-2 px-4 py-3 @min-[680px]:grid-cols-[12rem_1fr_10rem]"
            >
              <div>
                <div className="font-medium">{name}</div>
                <span className="font-mono text-xs text-fg-muted">{String(row.provider)}</span>
              </div>
              <div className="grid content-start gap-1 text-xs text-fg-muted">
                <span>{String(row.detail)}</span>
                {typeof row.lastSuccess === "number" && (
                  <span>Last successful check · {new Date(row.lastSuccess).toLocaleString()}</span>
                )}
                {apps && <a className="hover:underline" href={href("applications")}>Apps · {apps}</a>}
                {link && (
                  <div className="flex flex-wrap gap-x-3">
                    <a className="text-fg underline" href={href(link[0])}>{link[1]}</a>
                    {name === "Models" && <a className="text-fg underline" href={href("usage")}>Review charges</a>}
                    {source && host?.providers && (
                      <a className="text-fg underline" href="#service-settings">Configure</a>
                    )}
                  </div>
                )}
              </div>
              <span className="flex items-center self-start gap-1.5 text-xs @min-[680px]:justify-self-end">
                <span
                  className={"size-1.5 rounded-full " + (label === "Ready" ?
                    "bg-teal-500" :
                    label === "Off"
                    ? "bg-icon-muted"
                    : label === "Validating"
                    ? "bg-sky-500"
                    : "bg-warning")}
                />
                {label}
              </span>
            </li>
          )
        })}
        {issues && !failed.length && <li className="p-4 text-fg-muted">No issues detected by these checks.</li>}
      </ul>
      <p className="text-xs text-fg-muted">
        Read checks show their last success since startup. Other rows reflect configuration only. Apps are listed by
        their current grants.
      </p>
    </>
  )
}

function LiveInventory() {
  const result = useAtomValue(hostQuery)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  return <Inventory {...host ? { host } : {}} />
}

/** @internal */
export function ProviderChecks() {
  const { operator } = useScreen()
  return (
    <section className="mx-auto grid max-w-5xl gap-3 p-3 @min-[720px]:p-6">
      {operator.preview ? <Inventory /> : <LiveInventory />}
      <div id="service-settings" className="grid gap-3 scroll-mt-4">
        <HostSettings />
      </div>
    </section>
  )
}
