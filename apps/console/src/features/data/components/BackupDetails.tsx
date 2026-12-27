/**
 * What a backup holds: its files, sizes and databases. Most visits do not need it, so it starts closed.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { Readings } from "../../platform/components/Readings.tsx"
import type { BackupReport } from "../model/backupReports.ts"

const size = (bytes: number, format: Format) => Number.isFinite(bytes) ? format.bytes(bytes) : "Unknown"

/**
 * The readings of one repository. `named` shows its name, for a workspace with more than one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupDetails({ report, named }: { report: BackupReport; named: boolean }) {
  const format = useFormat()
  const files = report.expected >= 0

  if (!files && !(report.inventory > 0)) return null

  return (
    <Disclosure label={named ? report.name + " details" : "Details"}>
      <div className="rounded-xl bg-panel px-4 py-2 shadow-card">
        <Readings
          items={[
            ["Backup size", report.inventory > 0 ? size(report.size, format) : null],
            ["Oldest off-site backup", report.oldest > 0 ? format.when(report.oldest, Date.now()) : null],
            [
              "Files copied",
              files
                ? Number.isFinite(report.copied)
                  ? format.number(report.copied) + " of " + format.number(report.expected)
                  : "Unknown"
                : null
            ],
            ["File size", files ? size(report.objectBytes, format) : null],
            ["List of files", files ? report.listed ? "Included" : "Missing" : null],
            ["Changes not backed up", files ? format.duration(report.gap * 1000) : null],
            ["Database copies here", files ? size(report.pointBytes, format) : null],
            ["Last test restore took", report.duration >= 0 ? format.duration(report.duration * 1000) : null]
          ]}
        />
      </div>
      {report.databases.length > 0 && (
        <Table aria-label="Backed up databases">
          <TableHeader>
            <TableRow>
              <TableHead>Database</TableHead>
              <TableHead numeric>Size</TableHead>
              <TableHead numeric>Connections</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.databases.map((database) => (
              <TableRow key={database.database}>
                <TableCell className="font-medium">{database.database}</TableCell>
                <TableCell numeric>{format.bytes(database.bytes)}</TableCell>
                <TableCell numeric>{format.number(database.connections)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Disclosure>
  )
}
