/**
 * Which apps may use an account, with one switch each.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { assignBinding, bindingsAtom, revokeBinding, switchOn } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import {
  type AccessAsk,
  accessLabels,
  type AccessLevel,
  accessLevels,
  asksFor,
  grantOf,
  levelOf,
  slotOf,
  targetName
} from "../model/access.ts"
import type { Account } from "../model/account.ts"
import type { Binding } from "../model/binding.ts"
import type { ToolOperation } from "../model/toolOperation.ts"
import { type Target, TargetSelect } from "./TargetSelect.tsx"

function AppSwitch({ account, ask, binding, operations, named }: {
  account: Account
  ask: AccessAsk
  binding: Binding | undefined
  operations: ReadonlyArray<ToolOperation>
  /** The app asks more than once, so its row says which this is. */
  named: boolean
}) {
  const { href } = useScreen()
  const slot = binding?.slot ?? slotOf(ask, account.id)
  // The slot may hold another account. Turning the switch on moves it here.
  const own = binding?.connection === account.id ? binding : undefined
  const active = own?.active === true
  const all = accessLevels(ask, operations)
  const [wanted, setWanted] = useState<AccessLevel>(
    own && levelOf(all, own.operations) || (all.read ? "read" : "change")
  )
  const [choosing, choose] = useState(false)
  const enable = useWrite(switchOn(account.id + "/" + ask.app.id + "/" + slot))
  const assign = useWrite(assignBinding)
  const revoke = useWrite(revokeBinding(binding?.id ?? ""))

  const level = active ? levelOf(all, own.operations) : wanted
  const pending = enable.pending || assign.pending || revoke.pending
  const on = active || choosing || enable.pending
  const failure = enable.message() ?? revoke.message() ?? (choosing || active ? assign.message() : undefined)

  function names(next: AccessLevel, allowed?: ReadonlyArray<string>) {
    const levels = accessLevels(ask, operations, allowed)
    return levels[next] ?? levels.read ?? levels.change ?? []
  }

  const grant = {
    app: ask.app.id,
    environment: account.environment ?? "production",
    slot,
    connection: account.id,
    kind: ask.kind,
    ...own?.policy && { policy: own.policy },
    ...binding && { revision: binding.revision }
  } as const

  function toggle(checked: boolean) {
    if (!checked) {
      choose(false)
      if (binding && active) void revoke.submit({ revision: binding.revision })
      return
    }
    void enable.submit({ grant, prefer: own?.target, operations: (allowed) => names(wanted, allowed) })
      .then((exit) => choose(Exit.isSuccess(exit) && !exit.value))
  }

  function pick(target: Target) {
    void assign.submit({ ...grant, target: target.id, operations: names(wanted, target.allowedOperations) })
      .then((exit) => {
        if (Exit.isSuccess(exit)) choose(false)
      })
  }

  function setLevel(next: AccessLevel) {
    setWanted(next)
    if (own && active) void assign.submit({ ...grant, target: own.target, operations: names(next) })
  }

  const title = ask.app.name + (named ? ", " + ask.slot : "")

  return (
    <div>
      <SettingsRow
        icon={<AppMark app={ask.app.slug} />}
        title={<span id={"access-" + ask.id}>{title}</span>}
        hint={binding?.active && !own ? "Uses another account now. Turn on to switch it to this one." : ask.purpose}
      >
        <Switch
          aria-labelledby={"access-" + ask.id}
          checked={on}
          disabled={pending || !ask.app.id}
          onCheckedChange={toggle}
        />
      </SettingsRow>
      {on && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:pl-12">
          {all.read && all.change
            ? (
              <SegmentedControl
                size="sm"
                aria-label={"What " + title + " can do"}
                value={level ?? ""}
                disabled={pending}
                onValueChange={(next) => setLevel(next === "change" ? "change" : "read")}
              >
                <SegmentedControlItem className="flex-none" value="read">{accessLabels.read}</SegmentedControlItem>
                <SegmentedControlItem className="flex-none" value="change">{accessLabels.change}</SegmentedControlItem>
              </SegmentedControl>
            )
            : <span className="text-xs text-fg-muted">{accessLabels[all.change ? "change" : "read"]}</span>}
          {active && !level && <span className="text-xs text-fg-muted">Custom</span>}
          {active && ask.kind !== "account" && (
            <span className="min-w-0 truncate text-xs text-fg-muted">
              {own.targetLabel ?? targetName(ask.kind)}
            </span>
          )}
          {active && (
            <a
              className="ml-auto text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline"
              href={href("bindings", own.id)}
            >
              More
            </a>
          )}
          {choosing && <TargetSelect account={account.id} kind={ask.kind} value="" disabled={pending} change={pick} />}
        </div>
      )}
      {failure && <p role="alert" className="px-4 pb-3 text-xs text-danger-fg sm:pl-12">{failure}</p>}
    </div>
  )
}

/**
 * One row for each app that asks for an account like this one. A switch saves at once. Turning it on asks which
 * repository, project or file only when there are several.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessSwitches({ account }: { account: Account }) {
  const apps = useAtomValue(serviceAppsAtom)
  const bindings = useAtomValue(bindingsAtom)
  const operations = useAtomValue(operationsAtom)
  const refreshApps = useAtomRefresh(serviceAppsAtom)
  const refreshBindings = useAtomRefresh(bindingsAtom)
  const refreshOperations = useAtomRefresh(operationsAtom)

  const loaded = AsyncResult.all([apps, bindings, operations])

  if (AsyncResult.isFailure(loaded)) {
    return (
      <SettingsRow title="Couldn’t load your apps" role="alert">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            refreshApps()
            refreshBindings()
            refreshOperations()
          }}
        >
          Try again
        </Button>
      </SettingsRow>
    )
  }
  if (!AsyncResult.isSuccess(loaded)) {
    return (
      <div role="status">
        <span className="sr-only">Loading apps</span>
        {[40, 55].map((width) => (
          <SettingsRow
            key={width}
            icon={<SkeletonBox width={16} height={16} />}
            title={<SkeletonBox width={width} height={12} />}
          >
            <SkeletonBox width={30} height={20} radius={10} />
          </SettingsRow>
        ))}
      </div>
    )
  }

  const [appRows, bindingRows, catalogue] = loaded.value
  const asks = asksFor(appRows, account.provider, catalogue)

  if (!asks.length) {
    return (
      <SettingsRow
        title={"No app asks for " + providerLabel("account", account.provider) + " yet"}
        hint="Apps that can use it appear here after you install or update them."
      />
    )
  }

  return asks.map((ask) => (
    <AppSwitch
      key={ask.id}
      account={account}
      ask={ask}
      binding={grantOf(bindingRows, ask, account.id)}
      operations={catalogue}
      named={asks.filter((other) => other.app.id === ask.app.id).length > 1}
    />
  ))
}
