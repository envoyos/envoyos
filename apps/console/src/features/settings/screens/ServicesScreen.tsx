/**
 * Show the result of each check separately from a pending configuration change.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import * as Icons from "@envoyos/ui/icons"
import { SearchField } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Status } from "@envoyos/ui/status"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { registrationsAtom } from "../../connections/atoms/accounts.ts"
import { accountProviders } from "../../connections/model/accountProviders.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"
import type { Page } from "../../shell/model/pages.ts"
import { infrastructureAtom, type ServiceCheck } from "../atoms/services.ts"
import { HostSettings } from "../components/HostSettings.tsx"
import { ServicesSkeleton } from "../components/SettingsSkeleton.tsx"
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

const serviceIcons: Record<string, typeof Icons.ActivityIcon> = {
  Database: Icons.DatabaseIcon,
  Inbox: Icons.InboxIcon,
  Telegram: Icons.SendIcon,
  Models: Icons.SparklesIcon,
  "Object storage": Icons.HardDriveIcon,
  Observability: Icons.ChartLineIcon,
  Email: Icons.MailIcon,
  Cache: Icons.ZapIcon,
  Backups: Icons.ArchiveIcon,
  Embeddings: Icons.LayersIcon,
  Search: Icons.Search,
  Realtime: Icons.ActivityIcon,
  Credentials: Icons.KeyRound,
  "Rate limits": Icons.GaugeIcon,
  Media: Icons.ImageIcon,
  "Error reports": Icons.CircleAlert,
  PDF: Icons.FileTextIcon,
  OCR: Icons.ScanIcon,
  Geocoding: Icons.MapPinIcon,
  SMS: Icons.MessageSquareIcon,
  "Upload scanning": Icons.ShieldCheckIcon,
  "Public assets": Icons.GlobeIcon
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

function state(row: ServiceCheck, validating: boolean) {
  if (validating || row.status === "Pending") return "Validating"
  if (row.status === "Off" || row.status === "Configured") return row.status
  if (row.status === "Unavailable") return "Degraded"
  return providerNeedsAttention(row) ? "Blocked" : "Ready"
}

function Inventory({ rows, host, loading = false }: {
  rows: ReadonlyArray<ServiceCheck>
  host?: typeof Agent.Type
  loading?: boolean
}) {
  const { href } = useScreen()
  const recheck = useAtomRefresh(infrastructureAtom)
  const checking = useAtomValue(infrastructureAtom).waiting
  const [filter, setFilter] = useState("All")
  const [search, setSearch] = useState("")

  const revision = host?.providers?.revision
  const previous = useRef(revision)

  // A new settings revision reruns the checks on the server, so read them again.
  useEffect(() => {
    const changed = previous.current !== undefined && previous.current !== revision
    previous.current = revision

    if (changed) recheck()
  }, [revision, recheck])

  const checks = rows.map((row) => {
    const name = row.name
    const source = sources[name]
    const receipt = source && host?.history.find((item) => item.action.split(" ")[1] === source)
    const label = state(row, !!receipt && receipt.phase === "running")
    const group = providerNeedsAttention(row) ? "Needs attention" : label
    const provider = row.provider !== "off" ? providerNames.get(row.provider) ?? humanize(row.provider) : ""
    const detail = description(row.detail)
    const apps = row.apps.map(humanize).join(", ")

    return { name, source, provider, label, group, detail, apps, row }
  })

  const groups = ["Needs attention", "Validating", "Ready", "Configured", "Off"]
    .map((name) => ({ name, items: checks.filter((item) => item.group === name) }))
  const options = [{ name: "All", items: checks }, ...groups]
  const query = search.trim().toLowerCase()
  const matches = groups.flatMap(({ name, items }) => (filter === "All" || name === filter) ? items : [])
    .filter(({ name, provider, detail, apps, label }) =>
      [name, provider, detail, apps, label].some((value) => value.toLowerCase().includes(query))
    )

  return (
    <section className="grid min-w-0 gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-medium text-ink">Shared services</h2>
        <a
          className="focus-ring inline-flex items-center gap-1.5 px-2 text-xs text-fg-muted hover:text-ink"
          href="#service-settings"
        >
          <Icons.SettingsIcon size={14} /> Service settings
        </a>
        <Button variant="secondary" disabled={checking} onClick={recheck}>
          <Icons.RefreshCwIcon size={14} /> Check again
        </Button>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Service status" className="flex flex-wrap gap-1">
          {options.map(({ name, items }) =>
            (items.length > 0 || filter === name || name === "All") && (
              <Button
                key={name}
                size="sm"
                variant={filter === name ? "secondary" : "ghost"}
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
              >
                {name === "Needs attention" && <Icons.TriangleAlertIcon size={14} className="text-warning-fg" />}
                {name} <span className="tabular-nums text-fg-muted">{items.length}</span>
              </Button>
            )
          )}
        </div>
        <SearchField
          className="w-full @min-[840px]:w-60"
          value={search}
          onValueChange={setSearch}
          aria-label="Search services"
          placeholder="Search services"
        />
      </div>
      <ul className="grid gap-3 @min-[810px]:grid-cols-2">
        {matches.map(({ name, label, provider, detail, source, group, apps, row }) => {
          const link = links[name]
          const Icon = serviceIcons[name] ?? Icons.PlugIcon
          const issue = group === "Needs attention"

          return (
            <li
              key={name}
              className={issue
                ? "col-span-full flex flex-wrap items-center gap-3 rounded-xl border border-warning-fg/25 bg-warning-fg/5 p-4"
                : "flex flex-wrap items-center gap-3 rounded-xl border border-hairline p-4"}
            >
              <span
                className={issue
                  ? "grid size-9 place-items-center rounded-lg bg-warning-fg/10 text-warning-fg"
                  : "grid size-9 place-items-center rounded-lg bg-field text-fg-muted"}
              >
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1 basis-28 wrap-anywhere">
                <h3 className="font-medium text-ink">{name}</h3>
                {provider && <p className="mt-0.5 text-xs text-fg-muted">{provider}</p>}
              </div>
              {label === "Configured" ? <Status kind="neutral">Configured</Status> : <StatusValue name={label} />}
              <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-xs text-fg-muted wrap-anywhere empty:hidden">
                {detail && row.detail !== "Configuration only" && row.detail !== "Not enabled" && (
                  <span title={row.detail}>{detail}</span>
                )}
                {row.lastSuccess !== null && (
                  <span title={new Date(row.lastSuccess).toLocaleString()}>
                    Last passed {display("checked", row.lastSuccess)}
                  </span>
                )}
                {apps && (
                  <a className="focus-ring hover:underline" href={href("applications")}>
                    Apps with access include {apps}
                  </a>
                )}
                {link && (
                  <div className="ml-auto flex flex-wrap items-center gap-3 text-fg">
                    <a className="focus-ring inline-flex items-center gap-1 hover:underline" href={href(link[0])}>
                      {link[1]} <Icons.ArrowUpRightIcon size={13} />
                    </a>
                    {name === "Models" && (
                      <a className="focus-ring hover:underline" href={href("usage")}>Review charges</a>
                    )}
                    {source && loading && (
                      <Skeleton loading label="Loading service settings">
                        <span>Configure</span>
                      </Skeleton>
                    )}
                    {source && host?.providers && (
                      <a className="focus-ring hover:underline" href="#service-settings">Configure</a>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
        {!matches.length && (
          <li role="status" className="col-span-full py-6 text-center text-fg-muted">
            {!rows.length ? "No service checks yet." : (
              <>
                No matching services.{" "}
                <Button
                  variant="link"
                  onClick={() => {
                    setSearch("")
                    setFilter("All")
                  }}
                >
                  Clear filters
                </Button>
              </>
            )}
          </li>
        )}
      </ul>
      <p className="text-xs leading-relaxed text-fg-muted">
        Configured services have saved settings but no connection test. Checks reset on restart and never send messages
        or call AI models.
      </p>
    </section>
  )
}

function LiveInventory({ rows }: { rows: ReadonlyArray<ServiceCheck> }) {
  const result = useAtomValue(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(result))

  return <Inventory rows={rows} loading={result._tag === "Initial"} {...host ? { host } : {}} />
}

function OAuthClients() {
  const { operator, notify } = useScreen()
  const query = operator.toolPreview?.registrations ?? registrationsAtom
  const clients = useAtomValue(query)
  const refresh = useAtomRefresh(query)

  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-medium text-ink">OAuth clients</h2>
      {clients._tag === "Initial" && (
        <Skeleton loading label="Loading OAuth clients">
          <div className="h-40 rounded-xl border border-hairline" />
        </Skeleton>
      )}
      {clients._tag === "Failure" && (
        <p role="alert" className="flex items-center gap-3">
          Couldn’t check provider settings.
          <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
        </p>
      )}
      {clients._tag === "Success" && (
        <ul className="divide-y divide-hairline rounded-xl border border-hairline">
          {clients.value.map((row) => (
            <li key={row.provider} className="flex flex-wrap items-center gap-3 p-4">
              <ProviderMark provider={row.provider} />
              <div className="grid min-w-0 flex-1 basis-44 gap-1">
                <h3 className="font-medium text-ink">{accountProviders[row.provider]}</h3>
                <div className="flex items-center gap-2">
                  <code className="select-all text-xs text-fg-muted wrap-anywhere">{row.callback}</code>
                  <IconButton
                    aria-label={"Copy callback for " + accountProviders[row.provider]}
                    onClick={() =>
                      navigator.clipboard.writeText(row.callback).then(
                        () => notify("Callback address copied"),
                        () => notify("Couldn’t copy. Select the address to copy it manually.")
                      )}
                  >
                    <Icons.CopyIcon size={14} />
                  </IconButton>
                </div>
              </div>
              {row.missing.length ?
                <span className="text-xs text-warning-fg wrap-anywhere">Set {row.missing.join(", ")}</span> :
                <StatusValue name="Configured" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * The shared service checks, the OAuth client setup and the service settings.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServicesScreen() {
  const { operator } = useScreen()

  return (
    <QueryState atom={infrastructureAtom} name="services" pending={<ServicesSkeleton />}>
      {(rows) => (
        <section className="mx-auto grid max-w-5xl gap-7 px-3 pt-3 pb-16 @min-[720px]:px-[22px] @min-[720px]:pt-5">
          {operator.preview ? <Inventory rows={rows} /> : <LiveInventory rows={rows} />}
          <OAuthClients />
          <div id="service-settings" className="grid gap-3 scroll-mt-4">
            <HostSettings services checks={rows} />
          </div>
        </section>
      )}
    </QueryState>
  )
}
