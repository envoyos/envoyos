/**
 * The search document projection and its rebuilds.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchStatus } from "@envoyos/api/Workspace"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { DatabaseIcon, RotateCwIcon } from "@envoyos/ui/icons"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { rebuildIndex } from "../atoms/search.ts"
import { Reading, ReadingPanel } from "./ReadingPanel.tsx"

/**
 * The document projection's counts and its recent rebuilds, with a confirmed rebuild.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchDocuments({ status }: { status: typeof SearchStatus.Type }) {
  const format = useFormat()
  const [confirming, setConfirming] = useState(false)
  const rebuild = useWrite(rebuildIndex)
  const age = status.indexAgeMs

  return (
    <>
      <ReadingPanel
        heading="Documents"
        icon={<DatabaseIcon size={16} className="text-icon" />}
        action={
          <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
            <RotateCwIcon />Rebuild documents
          </Button>
        }
      >
        <Reading label="Documents" value={format.number(status.documents)} />
        <Reading label="Failed to read" value={format.number(status.failed)} />
        <Reading label="Generation" value={String(status.generation)} />
        <Reading label="Index age" value={age === null ? "—" : format.duration(age)} />
      </ReadingPanel>
      <section className="grid gap-2">
        <h2 className="font-medium">Document rebuilds</h2>
        <div className="divide-y divide-hairline rounded-xl border border-hairline">
          {!status.rebuilds.length && <p className="p-4 text-xs text-fg-muted">No rebuilds yet.</p>}
          {status.rebuilds.map((job) => (
            <div
              key={job.updatedAt}
              className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 p-4 text-xs text-fg-muted @min-[670px]:grid-cols-[2fr_1fr_1fr_1fr]"
            >
              <p>{display("updatedAt", job.updatedAt, format)}</p>
              <StatusValue name={job.phase === "complete" ? "Completed" : job.phase} />
              <span className="tabular-nums">{format.number(job.processed)} processed</span>
              <span className={job.failed ? "text-danger" : ""}>{format.number(job.failed)} failed</span>
            </div>
          ))}
        </div>
      </section>
      {confirming && (
        <Confirm
          title="Rebuild documents?"
          action="Rebuild documents"
          danger={false}
          pending={rebuild.pending}
          failure={rebuild.failure && failureMessage(rebuild.result)}
          onCancel={() => setConfirming(false)}
          onConfirm={() =>
            void rebuild.submit().then((exit) => {
              if (Exit.isSuccess(exit)) setConfirming(false)
            })}
        >
          <p>Search documents are read again from every provider. Search keeps working while this runs.</p>
        </Confirm>
      )}
    </>
  )
}
