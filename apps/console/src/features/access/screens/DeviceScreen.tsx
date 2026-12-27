/**
 * Show granted access and recent activity for a single paired device.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { machineAtom } from "../../platform/atoms/machines.ts"
import { MachineActivity } from "../../platform/components/MachineActivity.tsx"
import { devicesAtom } from "../atoms/access.ts"
import { FactRow } from "../components/FactRow.tsx"
import { deviceState } from "../model/access.ts"

function WorkerActivity({ id }: { id: string }) {
  const { href } = useScreen()
  const machine = machineAtom(id)
  const result = useAtomValue(machine)
  const refresh = useAtomRefresh(machine)
  const failure = failureTag(result)

  if (failure === "Missing") return <p className="text-fg-muted">This worker hasn’t connected yet.</p>
  if (AsyncResult.isFailure(result)) {
    return (
      <p role="alert">
        Couldn’t load the worker. <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
      </p>
    )
  }
  if (!AsyncResult.isSuccess(result)) {
    return (
      <Skeleton loading label="Loading worker">
        <div className="h-32 rounded-xl border border-hairline" />
      </Skeleton>
    )
  }

  return (
    <section className="grid gap-3">
      <header className="flex items-center justify-between">
        <h3 className="text-[13px] font-medium text-ink">Worker</h3>
        <a className={buttonVariants({ variant: "secondary", size: "sm" })} href={href("machines", id)}>Open machine</a>
      </header>
      <MachineActivity machine={result.value} />
    </section>
  )
}

/**
 * One paired client: what it can do, when it was last used and how to remove it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeviceScreen() {
  const format = useFormat()
  const screen = useScreen()
  const { deviceId } = useParams({ from: "/_app/devices/$deviceId" })
  const page = AsyncResult.value(useAtomValue(devicesAtom(screen.view.before)))
  const row = Option.getOrUndefined(page)?.items.find(({ id }) => id === deviceId)

  if (!row) return null

  const state = deviceState(row, Date.now())
  const permissions = [
    ...row.actions.map(humanize),
    ...row.scopes.map((scope) => scope.label + (scope.risk === "write" ? " (can change data)" : ""))
  ]

  return (
    <div className="grid gap-6">
      <SettingsList>
        <FactRow label="Status">
          <StatusValue name={state || "Active"} />
        </FactRow>
        <FactRow label="App">
          <AppLink app={row.app} />
        </FactRow>
        <FactRow label="Last used">
          {row.lastUse ? display("lastUse", row.lastUse, format) : "Never"}
        </FactRow>
        {!row.revoked && row.expires !== null && (
          <FactRow label={state ? "Access ended" : "Access ends"}>
            {display("expires", row.expires, format)}
          </FactRow>
        )}
        {permissions.length > 0 && (
          <FactRow label={row.revoked ? "It could" : "It can"}>
            <ul className="grid justify-items-end gap-1 text-right">
              {permissions.map((permission) => <li key={permission}>{permission}</li>)}
            </ul>
          </FactRow>
        )}
      </SettingsList>
      {row.kind === "worker"
        ? <WorkerActivity id={row.id} />
        : (
          <RelatedActivity
            {...screen}
            page="events"
            label="Recent activity in this app"
            match={(event) => event.app === row.app}
          />
        )}
      <Disclosure label="Details">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-fg-muted">Device ID</span>
          <Identifier value={row.id} />
        </div>
      </Disclosure>
    </div>
  )
}
