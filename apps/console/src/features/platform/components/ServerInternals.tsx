/**
 * The parts of the server an owner rarely opens: its services, its databases and the problems it got over.
 * @stability unstable
 * @since 0.0.1
 */
import type { DiagnosticsHost } from "@envoyos/protocol/DiagnosticsHost"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/humanize.ts"

type Diagnostics = typeof DiagnosticsHost.Type

function Services({ rows }: { rows: Diagnostics["containers"] }) {
  return (
    <Table aria-label="Services" layout="stack">
      <TableHeader>
        <TableRow>
          <TableHead>Service</TableHead>
          <TableHead>Status</TableHead>
          <TableHead numeric>CPU</TableHead>
          <TableHead numeric>Memory</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ service, status, cpu, memory }) => (
          <TableRow key={service}>
            <TableCell className="font-medium">{humanize(service)}</TableCell>
            <TableCell label="Status">
              <StatusValue name={status} {...status === "running" && { kind: "success" as const }} />
            </TableCell>
            <TableCell numeric label="CPU">{cpu}</TableCell>
            <TableCell numeric label="Memory">{memory.replace(/([KMG])iB/, " $1B")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Databases({ rows }: { rows: Diagnostics["databases"] }) {
  const format = useFormat()

  return (
    <Table aria-label="Databases" layout="stack">
      <TableHeader>
        <TableRow>
          <TableHead>Database</TableHead>
          <TableHead numeric>Size</TableHead>
          <TableHead numeric>Indexes</TableHead>
          <TableHead numeric>Open</TableHead>
          <TableHead numeric>Active</TableHead>
          <TableHead numeric>Waiting</TableHead>
          <TableHead numeric>Slow queries</TableHead>
          <TableHead numeric>Deadlocks</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.workload + row.name}>
            <TableCell className="font-medium">{humanize(row.name)}</TableCell>
            <TableCell numeric label="Size">{format.bytes(row.bytes)}</TableCell>
            <TableCell numeric label="Indexes">{format.bytes(row.indexes)}</TableCell>
            <TableCell numeric label="Open">{row.sessions}</TableCell>
            <TableCell numeric label="Active">{row.active}</TableCell>
            <TableCell numeric label="Waiting">{row.blocked}</TableCell>
            <TableCell numeric label="Slow queries">{row.longQueries}</TableCell>
            <TableCell numeric label="Deadlocks">{row.deadlocks}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * Folded tables of the services, the databases and the past problems.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServerInternals({ diagnostics }: { diagnostics: Diagnostics }) {
  const format = useFormat()
  const past = diagnostics.incidents.flatMap((incident) =>
    incident.resolved === null ? [] : [{ ...incident, resolved: incident.resolved }]
  )

  return (
    <div className="grid min-w-0 gap-3">
      <Disclosure label="Services">
        <Services rows={diagnostics.containers} />
      </Disclosure>
      <Disclosure label="Databases">
        <Databases rows={diagnostics.databases} />
      </Disclosure>
      {past.length > 0 && (
        <Disclosure label="Past problems">
          <ul className="divide-y divide-divider rounded-xl bg-panel px-4 text-[13px] shadow-card">
            {past.map(({ key, started, resolved, summary }) => (
              <li key={key + started} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                <span className="min-w-0 wrap-anywhere">{summary}</span>
                <span className="text-xs text-fg-muted tabular-nums">{format.range(started, resolved)}</span>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </div>
  )
}
