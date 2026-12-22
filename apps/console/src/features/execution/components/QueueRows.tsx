/**
 * The Queues table, with each run's actions in its row.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { executionName } from "../model/recordName.ts"
import type { Run } from "../model/run.ts"
import { runStatusKinds } from "../model/statusKinds.ts"
import { RunActions } from "./RunActions.tsx"

/**
 * One row per waiting or running run. A row's Cancel or Retry shows pending on that row alone.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueueRows({ runs }: { runs: ReadonlyArray<Run> }) {
  const format = useFormat()
  const { href } = useScreen()

  return (
    <div className="px-3 pb-4 @min-[720px]:px-[22px]">
      <Table layout="stack" className="text-left">
        <TableHeader>
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead>Application</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Updated</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => (
            <TableRow key={run.id}>
              <TableCell>
                <a data-record="" className="font-medium hover:underline" href={href("runs", run.id)}>
                  {executionName(run)}
                </a>
              </TableCell>
              <TableCell label="Application">
                <AppLink app={run.app} />
              </TableCell>
              <TableCell label="Status">
                <StatusValue name={run.status} kind={runStatusKinds[run.status]} />
              </TableCell>
              <TableCell label="Updated" className="tabular-nums text-fg-muted">
                {display("updated", run.updated, format)}
              </TableCell>
              <TableCell className="text-right">
                <RunActions run={run} size="sm" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
