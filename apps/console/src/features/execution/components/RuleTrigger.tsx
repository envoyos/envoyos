/**
 * The "When" line of an automation: the event and the app it happens in.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule } from "@envoyos/protocol/Automation"
import { AppMark } from "@envoyos/react-host/AppLabel"

import { eventPhrase, type RuleApps, ruleTriggers, type Trigger } from "../model/ruleCatalog.ts"
import { RuleChoice } from "./RuleChoice.tsx"

const eventId = (app: string, event: string) => app + "/" + event

/**
 * "When a file is added in Drive". The event lists what every app reports, and choosing an app moves to its first
 * event. `change` gets the newest version of the event.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleTrigger({ apps, rule, trigger, change }: {
  apps: RuleApps
  rule: typeof Rule.Type
  trigger: Trigger | undefined
  change: (trigger: Trigger) => void
}) {
  const triggers = ruleTriggers(apps)
  const sources = apps.filter((app) => app.events.length)
  const own = trigger?.app.events.map((event) => event.name) ?? []

  return (
    <section aria-label="When" className="grid gap-2 rounded-xl border border-hairline p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]">
        <span className="font-medium">When</span>
        <RuleChoice
          label="Event"
          value={trigger ? eventId(rule.source, rule.topic) : ""}
          invalid={!trigger}
          groups={sources.map((app) => ({
            label: app.name,
            options: Array.from(new Set(app.events.map((event) => event.name)), (name) => ({
              id: eventId(app.id, name),
              name: eventPhrase(name)
            }))
          }))}
          change={(id) => {
            const next = triggers.find((each) => eventId(each.app.id, each.name) === id)
            if (next) change(next)
          }}
        />
        <span className="text-fg-muted">in</span>
        <RuleChoice
          label="Application"
          value={trigger ? rule.source : ""}
          invalid={!trigger}
          groups={[{ options: sources.map((app) => ({ id: app.id, name: app.name, icon: <AppMark app={app.id} /> })) }]}
          change={(id) => {
            // The same event in another app is the closer choice than that app's first one.
            const inApp = triggers.filter((each) => each.app.id === id)
            const next = inApp.find((each) => own.includes(each.name) && each.name === rule.topic) ?? inApp[0]
            if (next) change(next)
          }}
        />
      </div>
      {!trigger && (
        <p role="alert" className="text-xs text-danger-fg">
          {(apps.find((app) => app.id === rule.source)?.name ?? "The app") + " no longer reports this. Choose another."}
        </p>
      )}
    </section>
  )
}
