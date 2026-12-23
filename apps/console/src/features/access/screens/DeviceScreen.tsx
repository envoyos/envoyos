/**
 * Show granted access and recent activity for a single paired device.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRightIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { machineAtom } from "../../platform/atoms/machines.ts"
import { MachineActivity } from "../../platform/components/MachineActivity.tsx"
import { devicesAtom } from "../atoms/access.ts"
import { RevokeDeviceButton } from "../components/AccessActions.tsx"

function WorkerActivity({ id }: { id: string }) {
  const { href } = useScreen()
  const machine = machineAtom(id)
  const result = useAtomValue(machine)
  const refresh = useAtomRefresh(machine)
  const failure = failureTag(result)

  if (failure === "Missing") return <p className="text-fg-muted">No machine has reported capacity for this device.</p>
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
        <h3 className="font-medium text-ink">Worker capacity</h3>
        <a
          className="focus-ring inline-flex items-center gap-1 text-xs text-fg-muted hover:text-ink"
          href={href("machines", id)}
        >
          View machine <ArrowUpRightIcon size={14} />
        </a>
      </header>
      <MachineActivity machine={result.value} />
    </section>
  )
}

/**
 * Review device permissions before revoking access.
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

  const worker = row.kind === "worker"

  return (
    <div className="@container grid gap-6">
      <section className="divide-y divide-hairline rounded-xl border border-hairline">
        <dl className="grid gap-5 p-4 @min-[410px]:grid-cols-2 @min-[760px]:grid-cols-4 [&_dt]:text-xs [&_dt]:text-fg-muted [&_dd]:mt-1.5">
          <div>
            <dt>Device ID</dt>
            <dd>
              <Identifier value={row.id} />
            </dd>
          </div>
          <div>
            <dt>Device type</dt>
            <dd>{row.kind === "app" ? "App client" : humanize(row.kind)}</dd>
          </div>
          <div>
            <dt>Last used</dt>
            <dd>{row.lastUse ? display("lastUse", row.lastUse, format) : "Never"}</dd>
          </div>
          <div>
            <dt>Access ends</dt>
            <dd>
              {row.revoked
                ? "Revoked"
                : row.expires === null
                ? "Starts when the device connects"
                : display("expires", row.expires, format)}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-fg-muted">
            <ShieldCheckIcon size={15} />
            {row.revoked ? "Previous permissions" : "Permissions"}
          </span>
          <AppLink app={row.app} />
          {row.actions.map((action) => (
            <span key={action} className="rounded-md bg-field px-2 py-1" title={action}>
              {humanize(action)}
            </span>
          ))}
          {row.scopes.map((scope) => (
            <span key={scope.name} className="rounded-md bg-field px-2 py-1" title={scope.name}>
              {scope.label}
              {scope.risk === "write" ? <span className="text-fg-muted">, can change data</span> : null}
            </span>
          ))}
          <span className="ml-auto">
            <RevokeDeviceButton device={row} />
          </span>
        </div>
      </section>
      {worker
        ? <WorkerActivity id={row.id} />
        : (
          <RelatedActivity
            {...screen}
            page="events"
            label="Recent application events"
            match={(event) => event.app === row.app}
          />
        )}
    </div>
  )
}
