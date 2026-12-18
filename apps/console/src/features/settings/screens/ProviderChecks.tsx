/**
 * Show the result of each check separately from a pending configuration change.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { registrations } from "../../connections/atoms/connections.ts"
import { accountProviders } from "../../connections/providerName.ts"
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

const providerNames = new Map([
  ["postgres", "PostgreSQL"],
  ["r2", "Cloudflare R2"],
  ["s3", "S3"],
  ["minio", "MinIO"],
  ["clamav", "ClamAV"],
  ["ffmpeg", "FFmpeg"],
  ["nats", "NATS"],
  ["ses", "Amazon SES"],
  ["sns", "Amazon SNS"],
  ["smtp", "SMTP"],
  ["kms", "KMS"],
  ["in-process", "In process"]
])

function description(detail: string) {
  if (detail === "Configuration only") return "Settings saved. Connection untested."
  if (detail === "Read check failed") return "Couldn’t read from this service."
  if (detail === "Broker reachable") return "Connection verified"
  if (detail === "Missing ERROR_DSN") return "Add a Sentry DSN to send error reports."
  return detail
}

function state(row: Entry, validating: boolean) {
  if (validating || row.status === "Pending") return "Validating"
  if (row.status === "Off" || row.status === "Configured") return row.status
  if (row.status === "Unavailable") return "Degraded"
  return providerNeedsAttention(row) ? "Blocked" : "Ready"
}

function Inventory({ host, loading = false }: { host?: typeof Agent.Type; loading?: boolean }) {
  const { rows, href, operator, view, pending } = useScreen()
  const [issues, setIssues] = useState(false)
  const failed = rows.filter(providerNeedsAttention)
  const revision = host?.providers?.revision
  const previous = useRef(revision)
  useEffect(() => {
    const changed = previous.current !== undefined && previous.current !== revision
    previous.current = revision
    if (changed && !pending) operator.list(view).invalidate()
  }, [revision, operator, view, pending])

  return (
    <>
      <header className="flex items-center gap-2 flex-wrap">
        <div className="mr-auto">
          <h2 className="font-medium">Shared services</h2>
          <p className="mt-1 text-xs text-fg-muted">
            Checks use your saved settings without calling AI models or sending messages.
          </p>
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
          const apps = Array.isArray(row.apps) ? row.apps.map((app) => humanize(String(app))).join(", ") : ""
          return (
            <li
              key={name}
              className="grid wrap-anywhere gap-x-5 gap-y-2 px-4 py-3 @min-[680px]:grid-cols-[12rem_1fr_10rem]"
            >
              <div>
                <div className="font-medium">{name}</div>
                {typeof row.provider === "string" && row.provider !== "off" && (
                  <span className="text-xs text-fg-muted">
                    {providerNames.get(row.provider) ?? humanize(row.provider)}
                  </span>
                )}
              </div>
              <div className="grid content-start gap-1 text-xs text-fg-muted">
                {typeof row.detail === "string" && <span title={row.detail}>{description(row.detail)}</span>}
                {typeof row.lastSuccess === "number" && (
                  <span>Last passed on {new Date(row.lastSuccess).toLocaleString()}</span>
                )}
                {apps && <a className="hover:underline" href={href("applications")}>Apps with access include {apps}</a>}
                {link && (
                  <div className="flex flex-wrap gap-x-3">
                    <a className="text-fg underline" href={href(link[0])}>{link[1]}</a>
                    {name === "Models" && <a className="text-fg underline" href={href("usage")}>Review charges</a>}
                    {source && loading && (
                      <Skeleton loading label="Loading service settings">
                        <span>Configure</span>
                      </Skeleton>
                    )}
                    {source && host?.providers && (
                      <a className="text-fg underline" href="#service-settings">Configure</a>
                    )}
                  </div>
                )}
              </div>
              <div className="self-start @min-[680px]:justify-self-end">
                <StatusValue name={label} />
              </div>
            </li>
          )
        })}
        {!rows.length && <li className="p-4 text-fg-muted">No service checks yet.</li>}
        {issues && rows.length > 0 && !failed.length && (
          <li className="p-4 text-fg-muted">No services need attention.</li>
        )}
      </ul>
      <p className="text-xs text-fg-muted">
        Check times reset when the server restarts. Services without a check show their saved settings. App lists
        reflect current permissions.
      </p>
    </>
  )
}

function LiveInventory() {
  const result = useAtomValue(hostQuery)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  return <Inventory loading={result._tag === "Initial"} {...host ? { host } : {}} />
}

function OAuthClients() {
  const { operator } = useScreen()
  const clients = useAtomValue(operator.toolPreview?.registrations ?? registrations)
  return (
    <>
      <section className="grid gap-2">
        <h3 className="font-medium">Connected account OAuth</h3>
        {clients._tag === "Failure" && <p role="alert">Couldn’t check provider settings.</p>}
        {clients._tag === "Success" && (
          <ul className="divide-y divide-hairline rounded-xl border border-hairline">
            {clients.value.map((row) => (
              <li key={row.provider} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="grid gap-1">
                  <strong>{accountProviders[row.provider]}</strong>
                  <code className="select-all text-xs text-fg-muted wrap-anywhere">{row.callback}</code>
                </div>
                <span className="text-xs wrap-anywhere">
                  {row.missing.length ? "Set " + row.missing.join(", ") : "Configured"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** @internal */
export function ProviderChecks() {
  const { operator } = useScreen()
  return (
    <section className="mx-auto grid max-w-5xl gap-3 p-3 @min-[720px]:px-[22px] @min-[720px]:py-5">
      {operator.preview ? <Inventory /> : <LiveInventory />}
      <OAuthClients />
      <div id="service-settings" className="grid gap-3 scroll-mt-4">
        <HostSettings />
      </div>
    </section>
  )
}
