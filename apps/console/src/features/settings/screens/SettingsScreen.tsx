import { rule } from "@envoyos/protocol/Notifications"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Schema } from "effect"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { DeliveryRule, time } from "../components/DeliveryRule.tsx"
import { HostSettings } from "../components/HostSettings.tsx"

/** @stability unstable */
export function SettingsScreen() {
  const { view, href } = useScreen()
  if (view.area === "delivery") return <DeliveryRules />

  return (
    <section className="mx-auto grid max-w-3xl gap-3 p-3 @min-[720px]:px-[22px] @min-[720px]:py-5">
      {view.area === "appearance" ?
        (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline p-4">
            <h2 className="font-medium text-ink">Console theme</h2>
            <ThemeSwitch labels />
          </div>
        ) :
        (
          <>
            <HostSettings />
            {!view.area && (
              <nav
                aria-label="Workspace settings"
                className="grid divide-y divide-hairline rounded-lg border border-hairline text-sm"
              >
                {[
                  ["Domains", href("settings") + "&area=domains"],
                  ["Delivery rules", href("settings") + "&area=delivery"],
                  ["Connected services", href("services")]
                ].map(([label, url]) => (
                  <a
                    className="focus-ring flex items-center justify-between px-4 py-3 transition-colors duration-150 hover:bg-hover"
                    key={url}
                    href={url}
                  >
                    {label}
                    <ChevronRightIcon size={14} className="text-icon-muted" />
                  </a>
                ))}
              </nav>
            )}
          </>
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
