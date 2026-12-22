/**
 * Workspace settings, addresses and delivery rules.
 * @stability unstable
 * @since 0.0.1
 */
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { BellIcon, ChevronRightIcon, PlugIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { channelsAtom } from "../atoms/channels.ts"
import { preferencesAtom } from "../atoms/delivery.ts"
import { installedAppsAtom } from "../atoms/installation.ts"
import { ClearRule } from "../components/ClearRule.tsx"
import { DeliveryRule } from "../components/DeliveryRule.tsx"
import { HostSettings } from "../components/HostSettings.tsx"
import { DeliveryRulesSkeleton } from "../components/SettingsSkeleton.tsx"
import { verifiedKinds } from "../model/channel.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { channelLabel, weekdays } from "../model/schedule.ts"

/**
 * Workspace settings, or the delivery rules when the URL asks for `area=delivery`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsScreen() {
  const { view, href } = useScreen()

  if (view.area === "delivery") {
    return (
      <QueryState atom={preferencesAtom} name="delivery rules" pending={<DeliveryRulesSkeleton />}>
        {(rules) => <DeliveryRules rules={rules} />}
      </QueryState>
    )
  }

  const home = new URL(identity?.origins.home ?? location.origin).hostname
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

function DeliveryRules({ rules }: { rules: ReadonlyArray<Preference> }) {
  const { href } = useScreen()
  const format = useFormat()
  const [editing, setEditing] = useState<{ initial?: Preference | undefined; quiet: boolean }>()
  const [clearing, setClearing] = useState<{ rule: Preference; name: string }>()
  const result = useAtomValue(installedAppsAtom)
  const retryApps = useAtomRefresh(installedAppsAtom)
  const destinations = useAtomValue(channelsAtom)
  const retryChannels = useAtomRefresh(channelsAtom)
  const verified = destinations._tag === "Success" ? verifiedKinds(destinations.value) : undefined
  const apps = new Map([["*", "All applications"]])
  if (result._tag === "Success") { for (const app of result.value) apps.set(app.id, app.name) }

  const saved = rules.filter((item) => item.rule !== null)
  const defaults = saved.find((item) => item.app === "*" && item.category === "*")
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
      {!saved.length && (
        <p className="rounded-lg border border-hairline p-5 text-fg-muted">
          Alerts go to Inbox. Add a rule to send them to other channels.
        </p>
      )}
      {saved.map((item) => {
        if (!item.rule) return null
        const { channels, quiet, timezone, digest, dailyLimit, urgentBypass } = item.rule
        const name = (item.category === "*" ? "All categories" : humanize(item.category)) + " for " +
          (item.app === "*" ? "all applications" : apps.get(item.app) ?? item.app)
        const missing = channels.filter((kind) => verified && !verified.has(kind))
        const entries = [
          ["Channels", channels.map(channelLabel).join(", ") || "Inbox only"],
          ["Quiet hours", quiet ? format.clock(quiet.start) + " to " + format.clock(quiet.end) : "Off"],
          [
            "Digest",
            digest
              ? (digest.weekday === undefined ? "Daily" : weekdays[digest.weekday]) + " at " +
                format.clock(digest.minute)
              : "Off"
          ],
          ["Limit per 24 hours", dailyLimit === undefined ? "Unlimited" : format.number(dailyLimit)]
        ]
        return (
          <article
            key={JSON.stringify([item.app, item.category])}
            className="overflow-hidden rounded-lg border border-hairline"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-panel px-4 py-3">
              {item.app !== "*" && result._tag === "Initial"
                ? (
                  <Skeleton loading label="Loading application name">
                    <h3 className="font-medium">Delivery rule for application</h3>
                  </Skeleton>
                )
                : <h3 className="wrap-anywhere font-medium">{name}</h3>}
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setClearing({ rule: item, name })}>
                  {item === defaults ? "Reset" : "Remove"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing({ quiet: false, initial: item })}>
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
                No verified destination for {missing.map(channelLabel).join(", ")}.{" "}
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
      {editing && (
        <DeliveryRule
          {...editing}
          existing={saved}
          verified={verified}
          apps={apps}
          close={() => setEditing(undefined)}
        />
      )}
      {clearing && <ClearRule {...clearing} close={() => setClearing(undefined)} />}
    </section>
  )
}
