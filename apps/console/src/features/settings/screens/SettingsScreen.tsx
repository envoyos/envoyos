import { rule } from "@envoyos/protocol/Notifications"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { DeliveryRule, time } from "../components/DeliveryRule.tsx"
import { HostSettings } from "../components/HostSettings.tsx"

/** @stability unstable */
export function SettingsScreen() {
  const { rows, href, act, operator, view } = useScreen()
  const [editing, setEditing] = useState<{ initial?: Entry | undefined; quiet: boolean }>()
  const { result } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const { result: destinations } = useQuery(operator.list({ ...view, page: "notifications", id: "", before: "" }))
  const verified = destinations._tag === "Success"
    ? new Set(destinations.value.filter((row) => row.verified != null && !row.disabled).map((row) => String(row.kind)))
    : undefined
  const apps = new Map([["*", "All applications"]])
  if (result._tag === "Success") { for (const app of result.value.map(serviceApp)) apps.set(app.id, app.name) }

  const defaults = rows.find((row) => row.app === "*" && row.category === "*")
  return (
    <section className="mx-auto grid max-w-3xl gap-4 p-4 @min-[720px]:p-6">
      <HostSettings />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="font-medium text-ink">Delivery rules</h2>
          <a className="text-xs text-fg-muted hover:text-ink" href={href("notifications")}>Manage channels →</a>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing({ quiet: true, initial: defaults })}>
            Quiet hours
          </Button>
          <Button onClick={() => setEditing({ quiet: false })}>Add rule</Button>
        </div>
      </header>
      {destinations._tag === "Failure" && (
        <p role="alert" className="text-xs text-warning-fg">Couldn’t verify delivery channels.</p>
      )}
      {result._tag === "Failure" && (
        <p role="alert" className="text-xs text-warning-fg">Apps unavailable. Only global rules can be added.</p>
      )}
      {!rows.length && (
        <p className="rounded-lg border border-hairline p-5 text-fg-muted">
          Alerts go to Inbox. Add a rule to send them to other channels.
        </p>
      )}
      {rows.map((row) => {
        if (!Schema.is(rule)(row.preference)) return null
        const { channels, quiet, timezone, digest, dailyLimit, urgentBypass } = row.preference
        const name = (row.category === "*" ? "All categories" : String(row.category)) + " for " +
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
              <h3 className="break-all font-medium">{name}</h3>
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
                {timezone} · {urgentBypass ? "Urgent alerts bypass the schedule" : "Urgent alerts follow the schedule"}
              </p>
            )}
          </article>
        )
      })}
      {editing && <DeliveryRule {...editing} verified={verified} apps={apps} close={() => setEditing(undefined)} />}
    </section>
  )
}
