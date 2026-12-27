/**
 * Every kind of record the workspace cleans up, with its last result. Most visits do not need it, so it starts closed.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionStatus } from "@envoyos/api/Workspace"
import { Disclosure } from "@envoyos/ui/collapsible"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { cleanupEntries, type CleanupEntry, targetSchedules } from "../model/retention.ts"

function keptFor({ target, days }: CleanupEntry, format: Format) {
  const schedule = targetSchedules[target]
  if (schedule) return schedule
  if (days === null) return "Forever"
  if (days === 0) return "Until it expires"

  const hours = Math.round(days * 24)
  if (days < 1) return hours + (hours === 1 ? " hour" : " hours")

  return format.number(days) + (days === 1 ? " day" : " days")
}

function Result({ run }: { run: CleanupEntry["run"] }) {
  const format = useFormat()

  if (!run) return "Not run yet"
  if (run.failure !== null) return <span className="text-danger-fg" title={run.failure}>Failed</span>
  if (!run.complete) return "Continues next hour"

  return run.deleted === 0 ? "Nothing to remove" : format.number(run.deleted) + " removed"
}

/**
 * The full cleanup list. Kinds with a fixed window are listed too, because that is where to see that they exist.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CleanupTable({ status }: { status: typeof RetentionStatus.Type }) {
  const format = useFormat()

  return (
    <Disclosure label="Everything that gets cleaned up">
      <Table aria-label="Cleanups" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>What</TableHead>
            <TableHead className="w-32 @min-lg/table:w-40">Kept for</TableHead>
            <TableHead className="hidden w-44 @min-lg/table:table-cell">Last cleanup</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cleanupEntries(status).map((entry) => (
            <TableRow key={entry.target}>
              <TableCell className="font-medium whitespace-normal">{entry.name}</TableCell>
              <TableCell className="text-fg-muted">{keptFor(entry, format)}</TableCell>
              <TableCell className="hidden text-fg-muted @min-lg/table:table-cell">
                <Result run={entry.run} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Disclosure>
  )
}
