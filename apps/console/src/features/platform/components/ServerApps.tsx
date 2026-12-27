/**
 * What each installed app uses of the server, with its limits and health one press away.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Request } from "@envoyos/protocol/Agent"
import { diagnosis, type DiagnosticsHost } from "@envoyos/protocol/DiagnosticsHost"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { ActivityIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { appStateKind, restoring, runtimeState } from "../model/installation.ts"
import { AppHealthDialog } from "./AppHealthDialog.tsx"
import { AppLimitsDialog } from "./AppLimitsDialog.tsx"

type Diagnostics = typeof DiagnosticsHost.Type

// Docker prints "64MiB / 512MiB". The other sizes on the page say MB for the same unit.
const memoryReading = (text: string) => text.replace(" / ", " of ").replaceAll(/([KMG])iB/g, " $1B")

/**
 * One row per installed app: its state, CPU, memory, database size and connections. A row that needs attention says
 * why under the name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServerApps({ host, diagnostics, send, disabled }: {
  host: typeof Agent.Type
  diagnostics: Diagnostics
  send: (request: typeof Request.Type) => void
  disabled: boolean
}) {
  const format = useFormat()
  const { href } = useScreen()
  const { identities } = useInstalledApps()
  const [open, setOpen] = useState<{ readonly id: string; readonly dialog: "health" | "limits" }>()

  const rows = diagnostics.apps.flatMap((report) => {
    const app = host.managed.find((row) => row.id === report.id)
    const database = diagnostics.databases.find((row) => row.workload === "app" && row.name === app?.slug)

    return app && app.status !== "removed"
      ? [{ app, report, database, name: identities.get(app.slug)?.name ?? humanize(app.slug) }]
      : []
  })
  if (rows.length === 0) return null

  const selected = rows.find(({ app }) => app.id === open?.id)
  const close = () => setOpen(undefined)

  return (
    <section className="grid min-w-0 gap-2.5">
      <h2 className="px-1 text-[13px] leading-5 font-medium text-ink">Apps</h2>
      <Table aria-label="Apps on this server" layout="stack">
        <TableHeader>
          <TableRow>
            <TableHead>App</TableHead>
            <TableHead>Status</TableHead>
            <TableHead numeric>CPU</TableHead>
            <TableHead numeric>Memory</TableHead>
            <TableHead numeric>Database</TableHead>
            <TableHead numeric>Connections</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ app, report, database, name }) => {
            const problem = app.running
              ? diagnosis(report.sample, diagnostics.sampledAt) ??
                (app.healthy ? undefined : "Its web address doesn’t answer. Check DNS.")
              : undefined
            const state = runtimeState(app)

            return (
              <TableRow key={app.id} className="relative">
                <TableCell>
                  <a
                    className="focus-ring rounded-sm font-medium hover:underline"
                    href={href("applications", app.slug)}
                  >
                    <AppLabel app={app.slug} />
                  </a>
                  {problem && <p className="mt-0.5 text-xs text-warning-fg">{problem}</p>}
                </TableCell>
                <TableCell label="Status">
                  <StatusValue name={state} kind={appStateKind(state) ?? "neutral"} />
                </TableCell>
                <TableCell numeric label="CPU">{app.running && app.cpu ? app.cpu : "—"}</TableCell>
                <TableCell numeric label="Memory">
                  {app.running && app.memory ? memoryReading(app.memory) : "—"}
                </TableCell>
                <TableCell numeric label="Database">{database ? format.bytes(database.bytes) : "—"}</TableCell>
                <TableCell numeric label="Connections">
                  {database
                    ? database.runtimeSessions + (database.limit === null ? "" : " of " + database.limit)
                    : "—"}
                </TableCell>
                <TableCell className="text-right @max-lg/table:absolute @max-lg/table:top-1.5 @max-lg/table:right-1.5">
                  <RowMenu label={name}>
                    <DropdownMenuItem icon={<ActivityIcon />} onClick={() => setOpen({ id: app.id, dialog: "health" })}>
                      Health
                    </DropdownMenuItem>
                    {app.status === "active" && (
                      <DropdownMenuItem
                        icon={<SlidersHorizontalIcon />}
                        disabled={disabled || restoring(host, app.id)}
                        onClick={() => setOpen({ id: app.id, dialog: "limits" })}
                      >
                        Change limits
                      </DropdownMenuItem>
                    )}
                  </RowMenu>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {selected && open?.dialog === "health" && (
        <AppHealthDialog name={selected.name} report={selected.report} close={close} />
      )}
      {selected && open?.dialog === "limits" && (
        <AppLimitsDialog
          app={selected.app}
          name={selected.name}
          expected={selected.report.limits}
          minimum={selected.report.profile?.minimum ?? 1}
          allowance={diagnostics.connections.available + Math.max(
            selected.database?.limit ?? selected.report.limits.connections,
            selected.database?.runtimeSessions ?? 0
          )}
          disabled={disabled}
          send={send}
          close={close}
        />
      )}
    </section>
  )
}
