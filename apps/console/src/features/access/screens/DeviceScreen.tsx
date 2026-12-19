/**
 * Show granted access and recent activity for a single paired device.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Skeleton } from "@envoyos/ui/skeleton"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, humanize, keyOf } from "../../../lib/records.ts"
import { MachineActivity } from "../../platform/components/MachineActivity.tsx"

function WorkerActivity() {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(operator.list({ ...view, page: "machines", id: "", before: "" }))
  const worker = result._tag === "Success" ? result.value.find((row) => keyOf(row) === view.id) : undefined

  if (result._tag === "Failure") {
    return (
      <p role="alert">
        Couldn’t load the worker. <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
      </p>
    )
  }
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading worker">
        <div className="h-32 rounded-xl border border-hairline" />
      </Skeleton>
    )
  }
  if (!worker) return <p className="text-fg-muted">No machine has reported capacity for this device.</p>

  return (
    <section className="grid gap-3">
      <header className="flex items-center justify-between">
        <h3 className="font-medium text-ink">Worker capacity</h3>
        <a
          className="focus-ring inline-flex items-center gap-1 text-xs text-fg-muted hover:text-ink"
          href={href("machines", view.id)}
        >
          View machine <ArrowUpRightIcon size={14} />
        </a>
      </header>
      <MachineActivity worker={worker} />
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
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  const worker = row.kind === "worker"

  return (
    <div className="@container grid gap-6">
      <section className="divide-y divide-hairline rounded-xl border border-hairline">
        <dl className="grid gap-5 p-4 @min-[410px]:grid-cols-2 @min-[760px]:grid-cols-4 [&_dt]:text-xs [&_dt]:text-fg-muted [&_dd]:mt-1.5">
          <div>
            <dt>Device ID</dt>
            <dd>
              <Identifier value={keyOf(row)} />
            </dd>
          </div>
          <div>
            <dt>Device type</dt>
            <dd>{humanize(String(row.kind))}</dd>
          </div>
          <div>
            <dt>Last used</dt>
            <dd>{row.lastUse ? display("lastUse", row.lastUse) : "Never"}</dd>
          </div>
          <div>
            <dt>{row.revoked ? "Revoked" : "Access ends"}</dt>
            <dd>{row.revoked ? display("revoked", row.revoked) : display("expires", row.expires)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-fg-muted">
            <ShieldCheckIcon size={15} />
            {row.revoked ? "Previous permissions" : "Permissions"}
          </span>
          <AppLink app={String(row.app)} />
          {Array.isArray(row.actions) &&
            row.actions.map((action) => (
              <span key={String(action)} className="rounded-md bg-field px-2 py-1" title={String(action)}>
                {humanize(String(action))}
              </span>
            ))}
        </div>
      </section>
      {worker
        ? <WorkerActivity />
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
