/**
 * How each app's background jobs run, under the queue, with an editor per app.
 * @stability unstable
 * @since 0.0.1
 */
import type { WorkerStatus } from "@envoyos/protocol/Workflows"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import type { StatusKind } from "@envoyos/ui/status"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { RefreshFailed } from "../../../components/RefreshFailed.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { workerPoliciesAtom } from "../atoms/workerPolicies.ts"
import { workerStateKinds } from "../model/statusKinds.ts"
import type { WorkerPolicy } from "../model/workerPolicy.ts"
import { WorkerPoliciesSkeleton } from "./WorkerPoliciesSkeleton.tsx"
import { dispatchModes, WorkerPolicyDialog } from "./WorkerPolicyDialog.tsx"

const reasons = {
  idle: ["On", "success"],
  running: ["Running", "running"],
  approval: ["Needs approval", "warning"],
  permission: ["Missing permission", "warning"],
  window: ["Outside its hours", "waiting"],
  retry: ["Waiting to try again", "waiting"],
  capacity: ["All workers busy", "waiting"],
  queued: ["Waiting for a worker", "waiting"],
  unhealthy: ["App unavailable", "failed"],
  paused: ["Paused", "paused"],
  draining: ["Finishing up", "warning"],
  stopped: ["Stopped", "paused"]
} as const satisfies Record<typeof WorkerStatus.Type["reason"], readonly [string, StatusKind]>

function PolicyStatus({ policy }: { policy: WorkerPolicy }) {
  // An app that takes jobs shows what its queue is doing now. Any other shows the owner's own setting.
  const [name, kind] = policy.state === "active" && policy.dispatch
    ? reasons[policy.dispatch.reason]
    : [dispatchModes[policy.state][0], workerStateKinds[policy.state]]

  return <StatusValue name={name} kind={kind} />
}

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
        className="mx-3 flex min-h-20 flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline p-4 @min-[720px]:mx-[22px]"
      >
        <p>Couldn’t load background jobs.</p>
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  const policies = loaded.value
  if (!policies.length) return null

  return (
    <div className="px-3 pb-6 @min-[720px]:px-[22px]">
      <SettingsList title="Background jobs by app">
        {result._tag === "Failure" && <RefreshFailed retry={refresh} />}
        <Skeleton id="queue-workers">
          <div className="divide-y divide-divider">
            {policies.map((policy) => (
              <SettingsRow
                key={policy.app}
                icon={<AppMark app={policy.app} />}
                title={policy.name}
                hint={[
                  format.number(policy.concurrency) + " at once",
                  policy.startMinute === 0 && policy.endMinute === 1440
                    ? "any time"
                    : format.clock(policy.startMinute) + " to " + format.clock(policy.endMinute),
                  ...policy.dispatch?.queued ? [format.number(policy.dispatch.queued) + " waiting"] : []
                ].join(", ")}
              >
                <PolicyStatus policy={policy} />
                <Button
                  variant="secondary"
                  aria-label={"Edit " + policy.name + " background jobs"}
                  onClick={() => setEditing(policy)}
                >
                  Edit
                </Button>
              </SettingsRow>
            ))}
          </div>
        </Skeleton>
      </SettingsList>
      {editing && <WorkerPolicyDialog policy={editing} close={() => setEditing(undefined)} />}
    </div>
  )
}
