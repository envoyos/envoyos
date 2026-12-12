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
    <section className="grid min-w-0 gap-5">
      <label className="flex items-center gap-3 text-sm">
        Example state
        <select
          className="rounded-sm bg-field p-2 focus-ring"
          value={state}
          onChange={(event) => setState(event.currentTarget.value as keyof typeof states)}
        >
          {Object.keys(states).map((name) => <option key={name}>{name}</option>)}
        </select>
      </label>
      <div className="grid min-w-0 gap-4 rounded-xl bg-bg-2 p-5 shadow-card">
        <h2 className="text-lg font-medium">Archive report</h2>
        <p role="status">
          <strong>{state}</strong> · {states[state]}
        </p>
        {state !== "Denied" && state !== "Loading" && state !== "Empty" && (
          <>
            <time dateTime="2026-12-12T09:18:22Z" className="text-sm text-fg-muted tabular-nums">
              12 Dec 2026 · 09:18:22 UTC
            </time>
            <code className="text-sm wrap-anywhere select-all">{runId}</code>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  copyId()
                }}
              >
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
