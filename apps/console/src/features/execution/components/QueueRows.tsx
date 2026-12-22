/**
 * The Queues table, with each run's actions in its row.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { recordName } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
import type { Run } from "../model/run.ts"
import { RunActions } from "./RunActions.tsx"

/**
 * One row per waiting or running run. A row's Cancel or Retry shows pending on that row alone.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueueRows({ runs }: { runs: ReadonlyArray<Run> }) {
  const { href } = useScreen()

  return (
    <div className="px-3 pb-4 @min-[720px]:px-[22px]">
      <div className="overflow-auto rounded-lg border border-hairline">
        <table
          data-stack=""
          className="w-full whitespace-nowrap text-left text-xs [&_th]:bg-panel [&_th]:font-medium [&_th]:text-fg-muted [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2.5"
        >
          <thead>
            <tr>
              <th>Job</th>
              <th>Application</th>
              <th>Status</th>
              <th>Updated</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {runs.map((run) => (
              <tr key={run.id} className="hover:bg-hover">
                <td>
                  <a data-record="" className="text-[13px] font-medium hover:underline" href={href("runs", run.id)}>
                    {recordName("queues", run)}
                  </a>
                </td>
                <td>
                  <AppLink app={run.app} />
                </td>
                <td>
                  <StatusValue name={run.status} />
                </td>
                <td className="tabular-nums text-fg-muted">{display("updated", run.updated)}</td>
                <td className="text-right">
                  <RunActions run={run} size="sm" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
