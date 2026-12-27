/**
 * The newest requests made through one account or grant.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { executionsAtom } from "../atoms/approvals.ts"
import { type Execution, executionRow } from "../model/toolOperation.ts"

/**
 * Show up to six requests that `match` selects, each linking to its page. Loading and failure stay inside this card.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentRequests({ match }: { match: (execution: Execution) => boolean }) {
  const format = useFormat()
  const { href } = useScreen()
  const result = useAtomValue(executionsAtom)
  const refresh = useAtomRefresh(executionsAtom)

  const recent = AsyncResult.isSuccess(result)
    ? result.value.filter(match).slice(0, 6).map((execution) => executionRow(execution, ""))
    : []

  return (
    <SettingsList title="Recent requests" level={3}>
      {AsyncResult.isFailure(result) ?
        (
          <div role="alert" className="flex min-h-13 items-center justify-between gap-2 px-4 text-[13px] text-fg-muted">
            Couldn’t load recent requests.
            <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        ) :
        AsyncResult.isInitial(result) ?
        (
          <div role="status" className="flex min-h-13 items-center px-4">
            <span className="sr-only">Loading recent requests</span>
            <SkeletonBox width="45%" height={12} />
          </div>
        ) :
        !recent.length ?
        <p className="px-4 py-4 text-[13px] text-fg-muted">None yet.</p> :
        recent.map((execution) => (
          <SettingsRow
            key={execution.id}
            className="relative hover:bg-hover"
            icon={<AppMark app={execution.app} />}
            title={
              <a className="truncate after:absolute after:inset-0" href={href("executions", execution.id)}>
                {execution.name}
              </a>
            }
            hint={format.when(execution.started, Date.now())}
          >
            <StatusValue name={execution.status} />
          </SettingsRow>
        ))}
    </SettingsList>
  )
}
