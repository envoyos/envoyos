/**
 * Workspace settings, addresses and delivery rules.
 * @stability unstable
 * @since 0.0.1
 */
import { rule } from "@envoyos/protocol/Notifications"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { BellIcon, ChevronRightIcon, PlugIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { DeliveryRule, time } from "../components/DeliveryRule.tsx"
import { HostSettings } from "../components/HostSettings.tsx"

/** @stability unstable */
export function SettingsScreen() {
  const { view, href, operator } = useScreen()

  if (view.area === "delivery") return <DeliveryRules />

  const home = operator.settingsPreview?.domain.host.setup?.hosts[0] ??
    new URL(identity?.origins.home ?? location.origin).hostname
  const links = [
    ["Delivery rules", "Channels and quiet hours", BellIcon, href("settings") + "&area=delivery"],
    ["Connected services", "Providers and usage limits", PlugIcon, href("services")]
  ] as const

  return (
    <section className="mx-auto grid max-w-[1040px] gap-6 px-4 pt-6 pb-20 @min-[720px]:px-8 @min-[720px]:pt-9">
      {view.area === "domains" ?
        <HostSettings /> :
        (
          <div className="grid items-start gap-6 @min-[860px]:grid-cols-[minmax(0,1fr)_17rem]">
            <HostSettings />
            <nav aria-label="Workspace settings" className="grid gap-3">
              <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-panel/40">
                <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                  <span className="mb-1 grid size-14 place-items-center rounded-2xl border border-hairline bg-panel shadow-sm">
                    <IdentityMark app="home" size={34} />
                  </span>
                  <h2 className="text-base font-medium text-ink wrap-anywhere">{identity?.name ?? "EnvoyOS"}</h2>
                  <code className="text-xs text-fg-muted wrap-anywhere">{home}</code>
                  <a
                    className="focus-ring mt-1 flex items-center gap-1 text-xs text-accent hover:underline"
                    href={href("settings") + "&area=domains"}
                  >
                    Manage domains <ChevronRightIcon size={13} />
                  </a>
                </div>
                {links.map(([label, description, Icon, url]) => (
                  <a
                    className="focus-ring flex items-center gap-3 px-4 py-4 hover:bg-hover"
                    aria-label={label}
                    key={url}
                    href={url}
                  >
                    <Icon size={17} className="shrink-0 text-fg-muted" />
                    <span className="grid flex-1 gap-0.5 font-medium">
                      {label}
                      <span className="text-xs font-normal text-fg-muted">{description}</span>
                    </span>
                    <ChevronRightIcon size={14} className="text-icon-muted" />
                  </a>
                ))}
              </div>
            </nav>
          </div>
        )}
    </section>
  )
}

function DeliveryRules() {
  const { rows, href, act, operator, view } = useScreen()
  const [editing, setEditing] = useState<{ initial?: Entry | undefined; quiet: boolean }>()
  const { result, refresh: retryApps } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const { result: destinations, refresh: retryChannels } = useQuery(
    operator.list({ ...view, page: "notifications", id: "", before: "" })
  )
  const verified = destinations._tag === "Success"
    ? new Set(destinations.value.filter((row) => row.verified != null && !row.disabled).map((row) => String(row.kind)))
    : undefined
  const apps = new Map([["*", "All applications"]])
  if (result._tag === "Success") { for (const app of result.value.map(serviceApp)) apps.set(app.id, app.name) }

  const defaults = rows.find((row) => row.app === "*" && row.category === "*")
  return (
    <section className="mx-auto grid max-w-3xl gap-3 p-3 @min-[720px]:px-[22px] @min-[720px]:py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="font-medium text-ink">Delivery rules</h2>
          <a className="text-xs text-fg-muted hover:text-ink hover:underline" href={href("notifications")}>
            Manage channels
          </a>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing({ quiet: true, initial: defaults })}>
            Quiet hours
          </Button>
          <Button onClick={() => setEditing({ quiet: false })}>Add rule</Button>
        </div>
      </header>
      {destinations._tag === "Failure" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-warning-fg">
          Couldn’t verify delivery channels.
          <Button size="sm" variant="secondary" onClick={retryChannels}>Retry</Button>
        </div>
      )}
      {result._tag === "Failure" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-warning-fg">
          Couldn’t load apps. You can still add rules for all apps.
          <Button size="sm" variant="secondary" onClick={retryApps}>Retry</Button>
        </div>
      )}
      {!rows.length && (
        <p className="rounded-lg border border-hairline p-5 text-fg-muted">
          Alerts go to Inbox. Add a rule to send them to other channels.
        </p>
      )}
      {rows.map((row) => {
        if (!Schema.is(rule)(row.preference)) return null
        const { channels, quiet, timezone, digest, dailyLimit, urgentBypass } = row.preference
        const name = (row.category === "*" ? "All categories" : humanize(String(row.category))) + " for " +
          (row.app === "*" ? "all applications" : apps.get(String(row.app)) ?? String(row.app))
        const missing = channels.filter((kind) => verified && !verified.has(kind))
        const entries = [
          [
            "Channels",
            channels.map((kind) => kind === "sms" ? "SMS" : kind[0]!.toUpperCase() + kind.slice(1)).join(", ") ||
            "Inbox only"
          ],
          ["Quiet hours", quiet ? time(quiet.start) + " – " + time(quiet.end) : "Off"],
          [
            "Digest",
            digest
              ? (digest.weekday === undefined
                ? "Daily"
                : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][digest.weekday]) +
                " at " + time(digest.minute)
              : "Off"
          ],
          ["Limit per 24 hours", dailyLimit?.toLocaleString() ?? "Unlimited"]
        ]
        return (
          <article
            key={JSON.stringify([row.app, row.category])}
            className="overflow-hidden rounded-lg border border-hairline"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-panel px-4 py-3">
              {row.app !== "*" && result._tag === "Initial"
                ? (
                  <Skeleton loading label="Loading application name">
                    <h3 className="font-medium">Delivery rule for application</h3>
                  </Skeleton>
                )
                : <h3 className="wrap-anywhere font-medium">{name}</h3>}
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => act("clear", { ...row, name })}>
                  {row === defaults ? "Reset" : "Remove"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing({ quiet: false, initial: row })}>
                  Edit
                </Button>
              </div>
            </header>
            <dl className="grid grid-cols-2 gap-4 p-4 @min-[620px]:grid-cols-4">
              {entries.map(([label, value]) => (
                <div key={label} className="grid content-start gap-1">
                  <dt className="text-xs text-fg-muted">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {missing.length > 0 && (
              <p className="px-4 pb-4 text-xs text-warning-fg">
                No verified destination for {missing.join(", ")}.{" "}
                <a href={href("notifications")} className="underline">Review channels</a>
              </p>
            )}
            {(quiet || digest) && (
              <p className="px-4 pb-4 text-xs text-fg-muted">
                Times use {timezone}.{" "}
                {urgentBypass ? "Urgent alerts bypass the schedule." : "Urgent alerts follow the schedule."}
              </p>
            )}
          </article>
        )
      })}
      {editing && <DeliveryRule {...editing} verified={verified} apps={apps} close={() => setEditing(undefined)} />}
    </section>
  )
}
