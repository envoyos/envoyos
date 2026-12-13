import { rule } from "@envoyos/protocol/Notifications"
import { Schema } from "effect"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf, title } from "../../../lib/records.ts"

function time(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
}

/** @stability unstable */
export function SettingsScreen() {
  const { rows, href } = useScreen()
  return (
    <section className="mx-auto grid max-w-3xl gap-4 p-4 @min-[720px]:p-6">
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-medium">Delivery rules</h2>
        <a className="text-xs text-accent hover:underline" href={href("notifications")}>Manage channels →</a>
      </header>
      {rows.length === 0 && (
        <p className="rounded-lg border border-hairline p-5 text-fg-muted">No delivery rules configured.</p>
      )}
      {rows.map((row) => {
        const pref = row.preference
        const policy = Schema.is(rule)(pref) ? pref : undefined
        const quiet = policy?.quiet
        const entries = policy
          ? [
            ["Channels", policy.channels.join(", ") || "None"],
            ["Quiet hours", quiet ? time(quiet.start) + " – " + time(quiet.end) + " · " + policy.timezone : "Off"],
            ["Urgent notifications", policy.urgentBypass ? "Bypass quiet hours" : "Follow schedule"],
            [
              "Digest",
              policy.digest
                ? (policy.digest.weekday === undefined ? "Daily" : "Weekly") + " at " + time(policy.digest.minute)
                : "Off"
            ]
          ]
          : [["Delivery", typeof pref === "string" ? pref : "Unknown"]]
        return (
          <article key={keyOf(row)} className="rounded-lg border border-hairline overflow-hidden">
            <h3 className="bg-panel px-4 py-3 font-medium">{title(row)}</h3>
            <dl>
              {entries.map(([name, value]) => (
                <div key={name} className="flex justify-between flex-wrap gap-2 border-t border-hairline px-4 py-3">
                  <dt className="text-fg-muted">{name}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </article>
        )
      })}
    </section>
  )
}
