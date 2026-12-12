/**
 * A local retry rehearsal with no connection to the workflow service.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Archive, CheckCircle2, CircleAlert, Copy, Workflow as WorkflowIcon } from "@envoyos/ui/icons"
import { Effect } from "effect"
import { useState } from "react"

import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Workflow run",
  group: "Feedback",
  lead: "Inspect a failed run and rehearse a retry with sample data."
}

const runId = "report_01kqs27ycad45prn0y9x8j66jc_2026-12-12_annual-archive"
const states = {
  Failed: "Storage timed out before any bytes were written.",
  Loading: "Loading attempts…",
  Empty: "No attempts yet.",
  Partial: "Attempt details are available. Logs are delayed.",
  Offline: "Offline. Showing the last known result.",
  Denied: "You no longer have access to this run.",
  Queued: "Retry queued.",
  Rejected: "Another operator already retried this run."
}

export default function Workflow() {
  const [state, setState] = useState<keyof typeof states>("Failed")
  const [copy, setCopy] = useState("Copy run ID")

  const copyId = () =>
    Effect.tryPromise(() => navigator.clipboard.writeText(runId)).pipe(
      Effect.match({ onFailure: () => setCopy("Select the ID to copy"), onSuccess: () => setCopy("Copied") }),
      Effect.runFork
    )

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-bg shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-bg-2 px-5 py-3 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <WorkflowIcon size={16} /> Workflows <span className="text-fg-subtle">/</span> Archive
        </span>
        <label className="flex items-center gap-3 text-sm">
          <span className="sr-only">Example state</span>
          <select
            className="rounded-sm bg-field p-2 focus-ring"
            value={state}
            onChange={(event) => setState(event.currentTarget.value as keyof typeof states)}
          >
            {Object.keys(states).map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </header>
      <div className="grid min-w-0 gap-5 p-5 sm:p-8">
        <h2 className="flex items-center gap-3 text-xl font-medium tracking-tight">
          <Archive size={20} />Archive report
        </h2>
        <div role="status" className="flex items-start gap-3 rounded-md bg-bg-2 p-4 text-sm">
          {state === "Failed"
            ? <CircleAlert className="mt-0.5 shrink-0 text-danger-fg" size={17} />
            : state === "Queued"
            ? <CheckCircle2 size={17} />
            : null}
          <div>
            <strong className="font-medium">{state}</strong>
            <p className="mt-1 text-fg-muted">{states[state]}</p>
          </div>
        </div>
        {state !== "Denied" && state !== "Loading" && state !== "Empty" && (
          <>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
              <dt className="text-fg-subtle">Started</dt>
              <dd>
                <time dateTime="2026-12-12T09:18:22Z" className="text-sm text-fg-muted tabular-nums">
                  12 Dec 2026 · 09:18:22 UTC
                </time>
              </dd>
              <dt className="text-fg-subtle">Run ID</dt>
              <dd>
                <code className="text-xs wrap-anywhere select-all">{runId}</code>
              </dd>
            </dl>
            <div className="flex flex-wrap justify-end gap-2 border-t border-hairline pt-5">
              <Button
                variant="secondary"
                onClick={() => {
                  copyId()
                }}
              >
                <Copy />
                {copy}
              </Button>
              {state === "Failed" && (
                <Dialog>
                  <DialogTrigger>Retry</DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Retry archive report?</DialogTitle>
                      <DialogDescription>
                        Queue one more attempt for the December archive. This demo writes no files.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose>Cancel</DialogClose>
                      <DialogClose variant="primary" action={() => setState("Queued")}>Retry run</DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
