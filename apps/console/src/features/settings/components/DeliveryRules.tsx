/**
 * What goes where: one line per delivery rule, the rule for everything first.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { BellIcon, PlusIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { installedAtom } from "../../platform/atoms/applications.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { channelLabel, weekdays } from "../model/schedule.ts"
import { ClearRule } from "./ClearRule.tsx"
import { DeliveryRule } from "./DeliveryRule.tsx"

type Rule = NonNullable<Preference["rule"]>

const isDefault = (item: Preference) => item.app === "*" && item.category === "*"

function whenOf(rule: Rule, defaults: Rule | undefined, format: Format) {
  const { digest, quiet, dailyLimit } = rule
  const schedule = digest
    ? (digest.weekday === undefined ? "Daily" : weekdays[digest.weekday]) + " at " + format.clock(digest.minute)
    : "Right away"
  // The most specific rule decides alone, so one without quiet hours rings at night.
  const hours = quiet && rule !== defaults
    ? "quiet " + format.clock(quiet.start) + " to " + format.clock(quiet.end)
    : !quiet && defaults?.quiet && !digest
    ? "no quiet hours"
    : undefined

  return [schedule, hours, dailyLimit === undefined ? undefined : "at most " + format.number(dailyLimit) + " a day"]
    .filter((part) => part !== undefined).join(", ")
}

/**
 * The delivery rules as a table. Until the owner makes a default rule, its line shows what happens without one.
 * @internal
 */
export function DeliveryRules({ rules, verified }: {
  rules: ReadonlyArray<Preference>
  verified: ReadonlySet<string>
}) {
  const format = useFormat()
  const installed = useAtomValue(installedAtom)
  const retry = useAtomRefresh(installedAtom)
  const [editing, edit] = useState<{ initial?: Preference | undefined; name?: string }>()
  const [clearing, clear] = useState<{ rule: Preference; name: string }>()

  const apps = new Map([["*", "Every app"]])
  if (installed._tag === "Success") {
    for (const app of installed.value) apps.set(app.id, app.name)
  }

  const saved = rules.filter((item) => item.rule !== null)
  const defaults = saved.find(isDefault)
  const nothing: Preference = { app: "*", category: "*", rule: null }
  const rows = [defaults ?? nothing, ...saved.filter((item) => !isDefault(item))]

  const nameOf = (item: Preference) => {
    if (isDefault(item)) return "Everything"

    const kind = item.category === "*" ? undefined : humanize(item.category)
    if (item.app === "*") return kind ?? "Everything"

    return (apps.get(item.app) ?? humanize(item.app)) + (kind ? ", " + kind.toLowerCase() : "")
  }

  return (
    <section className="grid min-w-0 gap-2.5" aria-labelledby="delivery-rules">
      <header className="flex min-h-7 flex-wrap items-center justify-between gap-2 px-1">
        <h2 id="delivery-rules" className="text-[13px] font-medium text-ink">What goes where</h2>
        <Button variant="secondary" onClick={() => edit({})}>
          <PlusIcon />Add rule
        </Button>
      </header>
      {installed._tag === "Failure" && (
        <Alert
          announce
          tone="warning"
          action={<Button size="sm" variant="secondary" onClick={retry}>Retry</Button>}
        >
          Couldn’t load your apps. You can still add rules for every app.
        </Alert>
      )}
      <Table layout="stack">
        <TableHeader>
          <TableRow>
            <TableHead>Alerts</TableHead>
            <TableHead>Go to</TableHead>
            <TableHead>When</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((item) => {
            const name = nameOf(item)
            const missing = item.rule?.channels.filter((kind) => !verified.has(kind)) ?? []

            return (
              <TableRow key={item.app + "/" + item.category}>
                <TableCell>
                  <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                    {item.app === "*" ? <BellIcon size={16} className="text-icon" /> : <AppMark app={item.app} />}
                    {item.app !== "*" && installed._tag === "Initial" ? <SkeletonBox width={90} height={13} /> : name}
                  </span>
                </TableCell>
                <TableCell label="Go to">
                  <span className="grid gap-0.5">
                    {["Inbox", ...item.rule?.channels.map(channelLabel) ?? []].join(", ")}
                    {missing.length > 0 && (
                      <span className="text-xs text-warning-fg">
                        {missing.map(channelLabel).join(" and ")} not connected
                      </span>
                    )}
                  </span>
                </TableCell>
                <TableCell label="When" className="whitespace-normal text-fg-muted tabular-nums">
                  {item.rule ? whenOf(item.rule, defaults?.rule ?? undefined, format) : "Right away"}
                </TableCell>
                <TableCell>
                  <span className="flex items-center justify-end gap-1 @max-lg/table:grow">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={"Edit " + name}
                      onClick={() => edit({ initial: item.rule ? item : undefined, name })}
                    >
                      Edit
                    </Button>
                    {item.rule && (
                      <RowMenu label={name}>
                        <DropdownMenuItem onSelect={() => clear({ rule: item, name })}>
                          {isDefault(item) ? "Reset" : "Remove"}
                        </DropdownMenuItem>
                      </RowMenu>
                    )}
                  </span>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {editing && (
        <DeliveryRule
          {...editing}
          existing={saved}
          verified={verified}
          apps={apps}
          close={() => edit(undefined)}
        />
      )}
      {clearing && <ClearRule {...clearing} close={() => clear(undefined)} />}
    </section>
  )
}
