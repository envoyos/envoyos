/**
 * The newest tool calls made through one account or binding.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ZapIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { executionsAtom } from "../atoms/approvals.ts"
import type { Execution } from "../model/toolOperation.ts"

/**
 * Show up to six calls that `match` selects, each linking to its review in the request history. Loading and Retry
 * stay inside this panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentRequests({ match }: { match: (execution: Execution) => boolean }) {
  const format = useFormat()
  const { href } = useScreen()
  const result = useAtomValue(executionsAtom)
  const refresh = useAtomRefresh(executionsAtom)

  const recent = AsyncResult.isSuccess(result) ? result.value.filter(match).slice(0, 6) : []

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
      <h3 className="flex h-11 items-center gap-2 border-b border-hairline bg-panel/50 px-4 font-medium">
        <ZapIcon size={15} className="text-fg-muted" />
        Recent requests
      </h3>
      {AsyncResult.isFailure(result) ?
        (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-fg-muted">
            Couldn’t load recent requests.
            <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        ) :
        AsyncResult.isInitial(result) ?
        (
          <div role="status" className="grid gap-2 px-4 py-3">
            <span className="sr-only">Loading recent requests</span>
            <SkeletonBox width="45%" height={12} />
            <SkeletonBox width="25%" height={10} />
          </div>
        ) :
        !recent.length ?
        <p className="p-4 text-fg-muted">No recent requests</p> :
        recent.map((execution) => (
          <div
            key={execution.id}
            className="relative flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover"
          >
            <div className="min-w-0">
              <p className="truncate">
                <a className="after:absolute after:inset-0" href={href("executions", execution.id)}>
                  {humanize(execution.operation)}
                </a>
              </p>
              <p className="text-xs text-fg-muted">{display("started", execution.started, format)}</p>
            </div>
            <StatusValue name={execution.state} />
          </div>
        ))}
    </section>
  )
}
