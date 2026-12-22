/**
 * Each app's worker policy beside the queue, with an editor per app.
 * @stability unstable
 * @since 0.0.1
 */
import type { WorkerStatus } from "@envoyos/protocol/Workflows"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { RefreshFailed } from "../../../components/RefreshFailed.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { workerPoliciesAtom } from "../atoms/workerPolicies.ts"
import type { WorkerPolicy } from "../model/workerPolicy.ts"
import { WorkerPoliciesSkeleton, workerRow } from "./WorkerPoliciesSkeleton.tsx"
import { dispatchModes, WorkerPolicyDialog } from "./WorkerPolicyDialog.tsx"

const reasons = {
  idle: "No pending jobs",
  running: "Running",
  approval: "Waiting for approval",
  permission: "Missing permission",
  window: "Outside working hours",
  retry: "Waiting for retry time",
  capacity: "All workers busy",
  queued: "Waiting for a worker",
  unhealthy: "Application unavailable",
  paused: "Paused by policy",
  draining: "Finishing active work",
  stopped: "Stopped by policy"
} satisfies Record<typeof WorkerStatus.Type["reason"], string>

/**
 * The worker policy of every app that has one. Loading and failure stay inside this section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkerPolicies() {
  const format = useFormat()
  const result = useAtomValue(workerPoliciesAtom)
  const refresh = useAtomRefresh(workerPoliciesAtom)
  const [editing, setEditing] = useState<WorkerPolicy>()
  const loaded = AsyncResult.value(result)

  if (result._tag === "Initial") return <WorkerPoliciesSkeleton />
  if (Option.isNone(loaded)) {
    return (
      <div
        role="alert"
        className="mx-3 mt-4 flex min-h-24 flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline p-4 @min-[720px]:mx-[22px]"
      >
        <p>Couldn’t load worker settings.</p>
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  const policies = loaded.value
  if (!policies.length) return null

  return (
    <section className="mx-3 mt-4 rounded-lg border border-hairline @min-[720px]:mx-[22px]">
      <h2 className="px-3 py-2 text-xs font-medium text-fg-muted">Application workers</h2>
      {result._tag === "Failure" && <RefreshFailed retry={refresh} />}
      <Skeleton id="queue-workers">
        {policies.map((policy) => (
          <div key={policy.app} className={workerRow}>
            <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
              <AppMark app={policy.app} />
              <span className="truncate">{policy.name}</span>
            </span>
            <StatusValue
              name={policy.state === "active" && policy.dispatch &&
                  !["idle", "running"].includes(policy.dispatch.reason)
                ? reasons[policy.dispatch.reason]
                : dispatchModes[policy.state][0]}
            />
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-fg-muted tabular-nums">
              {policy.dispatch ?
                (
                  <>
                    <span>{policy.dispatch.active} of {policy.concurrency} active</span>
                    <span>{policy.dispatch.queued} queued</span>
                  </>
                ) :
                <span>{policy.concurrency} at once</span>}
              {(policy.startMinute !== 0 || policy.endMinute !== 1440) && (
                <span>{format.clock(policy.startMinute)} to {format.clock(policy.endMinute)} {policy.timezone}</span>
              )}
            </span>
            <Button
              className="col-start-2 row-span-3 row-start-1 @min-[620px]:col-auto @min-[620px]:row-auto"
              variant="secondary"
              size="sm"
              aria-label={"Edit " + policy.name + " worker policy"}
              onClick={() => setEditing(policy)}
            >
              Edit
            </Button>
          </div>
        ))}
      </Skeleton>
      {editing && <WorkerPolicyDialog policy={editing} close={() => setEditing(undefined)} />}
    </section>
  )
}
