/**
 * What search covers, how fresh it is and the rebuild that reads everything again.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchStatus } from "@envoyos/api/Workspace"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { FileTextIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { rebuildIndex } from "../atoms/search.ts"

function RebuildHistory({ rebuilds }: { rebuilds: (typeof SearchStatus.Type)["rebuilds"] }) {
  const format = useFormat()
  if (!rebuilds.length) return null

  return (
    <Disclosure label="Rebuild history">
      <Table aria-label="Rebuilds" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead className="w-32 @min-lg/table:w-40">Status</TableHead>
            <TableHead numeric className="w-28 @min-lg/table:w-32">Documents</TableHead>
            <TableHead numeric className="hidden w-28 @min-lg/table:table-cell">Failed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rebuilds.map((job) => (
            <TableRow key={job.updatedAt}>
              <TableCell className="truncate">{format.when(job.updatedAt, Date.now())}</TableCell>
              <TableCell>
                <StatusValue name={job.phase === "complete" ? "Completed" : job.phase} />
              </TableCell>
              <TableCell numeric>{format.number(job.processed)}</TableCell>
              <TableCell
                numeric
                className={"hidden @min-lg/table:table-cell " + (job.failed ? "text-danger-fg" : "text-fg-muted")}
              >
                {format.number(job.failed)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Disclosure>
  )
}

/**
 * The number of searchable documents with a confirmed rebuild, then the recent rebuilds.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchDocuments({ status }: { status: typeof SearchStatus.Type }) {
  const format = useFormat()
  const [confirming, setConfirming] = useState(false)
  const rebuild = useWrite(rebuildIndex)

  const running = status.rebuilds[0]?.phase === "running"
  const count = format.number(status.documents) + (status.documents === 1 ? " document" : " documents")

  return (
    <div className="grid gap-3">
      <SettingsList aria-label="Documents">
        <SettingsRow
          icon={<FileTextIcon />}
          title={status.indexAgeMs === null ? "Nothing to search yet" : count + " can be found"}
          hint={
            <span className="grid gap-0.5">
              <span>
                {running
                  ? "Rebuilding now. Search keeps working."
                  : status.indexAgeMs === null
                  ? "Your apps add documents as you use them."
                  : status.indexAgeMs < 60_000
                  ? "Up to date"
                  : "Updated " + format.ago(Date.now() - status.indexAgeMs, Date.now())}
              </span>
              {status.failed > 0 && (
                <span className="text-danger-fg">
                  {format.number(status.failed)} couldn’t be read. Rebuild to try them again.
                </span>
              )}
            </span>
          }
        >
          <Button variant="secondary" onClick={() => setConfirming(true)}>Rebuild</Button>
        </SettingsRow>
      </SettingsList>
      <RebuildHistory rebuilds={status.rebuilds} />
      {confirming && (
        <Confirm
          title="Rebuild search?"
          action="Rebuild"
          danger={false}
          pending={rebuild.pending}
          failure={rebuild.failure && failureMessage(rebuild.result)}
          onCancel={() => setConfirming(false)}
          onConfirm={() =>
            void rebuild.submit().then((exit) => {
              if (Exit.isSuccess(exit)) setConfirming(false)
            })}
        >
          <p>EnvoyOS reads every document again. Search keeps working while it runs.</p>
        </Confirm>
      )}
    </div>
  )
}
