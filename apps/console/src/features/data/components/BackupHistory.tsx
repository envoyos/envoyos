/**
 * The newest result of each backup check.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { StatusValue } from "../../../components/Status.tsx"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import type { BackupEntry } from "../model/backupHistory.ts"

/**
 * One row per check, newest first.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupHistory({ entries }: { entries: ReadonlyArray<BackupEntry> }) {
  const format = useFormat()

  if (!entries.length) return null

  return (
    <section className="grid min-w-0 gap-2.5">
      <h2 className="px-1 text-[13px] leading-5 font-medium text-ink">History</h2>
      <Table aria-label="Backup history" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>Check</TableHead>
            <TableHead className="w-25 @min-lg/table:w-36">Result</TableHead>
            <TableHead className="w-31 @min-lg/table:w-52" numeric>When</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.key}>
              <TableCell className="font-medium whitespace-normal">
                {entry.name}
                {entry.note && (
                  <span className="block text-xs font-normal text-fg-muted @min-lg/table:ms-2 @min-lg/table:inline">
                    {entry.note}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <StatusValue name={entry.outcome} kind={entry.kind} />
              </TableCell>
              <TableCell numeric className="text-xs text-fg-muted">
                {entry.at > 0 ? format.when(entry.at, Date.now()) : "Never"}
                {entry.last !== undefined && (
                  <span className="hidden @min-lg/table:block">Last passed {whenPhrase(entry.last, format)}</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}
