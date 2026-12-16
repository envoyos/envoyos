/**
 * Inspect and change installation-specific dispatch and admission limits.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy, workerStatus } from "@envoyos/protocol/Workflows"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"

const policy = Schema.Struct({
  ...workerPolicy,
  app: Schema.String,
  name: Schema.String,
  dispatch: Schema.optionalKey(workerStatus)
})
type Policy = typeof policy.Type

const reasons = {
  idle: "No pending jobs",
  running: "Running",
  approval: "Waiting for approval",
  permission: "Required grant unavailable",
  window: "Outside dispatch hours",
  retry: "Waiting for retry time",
  capacity: "All eligible slots busy",
  queued: "Waiting for a worker",
  unhealthy: "Application unavailable",
  paused: "Paused by policy",
  draining: "Finishing active work",
  stopped: "Stopped by policy"
} satisfies Record<typeof workerStatus.Type["reason"], string>

const states = {
  active: ["Active", "Accept and start jobs during the dispatch window."],
  paused: ["Paused", "Accept new jobs and hold them until you resume."],
  draining: ["Draining", "Finish active work. Reject new jobs and hold queued jobs."],
  stopped: [
    "Stopped",
    "Cancel outstanding work and reject submissions. External changes may already have taken effect."
  ]
} as const

function clock(value: number) {
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0")
}

function minutes(value: string) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(value)) return NaN
  const [hours, minute] = value.split(":")
  return Number(hours) * 60 + Number(minute)
}

function Editor({ row, close }: { row: Policy; close: () => void }) {
  const { operator, view } = useScreen()
  const { submit, result } = useMutation(operator.command("workerPolicy"))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [state, setState] = useState(row.state)
  const form = useForm({
    defaultValues: {
      concurrency: String(row.concurrency),
      capacity: String(row.capacity),
      start: clock(row.startMinute),
      end: clock(row.endMinute)
    },
    onSubmit: ({ value }) => {
      const current = {
        ...row,
        state,
        concurrency: Number(value.concurrency),
        capacity: Number(value.capacity),
        startMinute: minutes(value.start),
        endMinute: minutes(value.end)
      }

      if (!Schema.is(policy)(current) || current.startMinute === current.endMinute) {
        setError("Use 1–32 slots, a capacity of 1–10,000 jobs and different start and end times in HH:MM.")
        return
      }

      setError("")
      setPending(true)
      submit({ row: { ...current, id: row.app }, key: crypto.randomUUID(), value: "" })
    }
  })

  useSavedChange(pending && result._tag === "Success" && !result.waiting, "Worker policy updated", () => {
    if (operator.preview) operator.detail({ ...view, id: "policies" }).invalidate()
    close()
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[470px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{row.name} workers</DialogTitle>
          <DialogDescription>Control job dispatch across this application’s workers.</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid gap-4 text-left">
            <div className="grid gap-2">
              <div
                className="grid grid-cols-2 gap-1 rounded-lg bg-field p-1 sm:grid-cols-4"
                role="group"
                aria-label="Dispatch mode"
              >
                {workerPolicy.state.literals.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="rounded-md px-1 py-1.5 text-xs font-medium text-fg-muted hover:text-fg aria-pressed:bg-selected aria-pressed:text-ink"
                    aria-pressed={state === key}
                    onClick={() => setState(key)}
                  >
                    {states[key][0]}
                  </button>
                ))}
              </div>
              <p className={state === "stopped" ? "text-xs text-danger" : "text-xs text-fg-muted"}>
                {states[state][1]}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {([
                ["concurrency", "Concurrent jobs"],
                ["capacity", "Outstanding jobs"],
                ["start", "Start · UTC"],
                ["end", "End · UTC"]
              ] as const).map(([name, label]) => (
                <form.Field name={name} key={name}>
                  {(field) => (
                    <label className="grid min-w-0 gap-1.5 text-xs font-medium">
                      {label}
                      <Input
                        value={field.state.value}
                        inputMode={name === "start" || name === "end" ? "text" : "numeric"}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    </label>
                  )}
                </form.Field>
              ))}
            </div>
            <p className="text-xs text-fg-muted">
              Use 00:00 to 24:00 for all-day dispatch. A window can cross midnight.
            </p>
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            {pending && result._tag === "Failure" && (
              <p role="alert" className="text-xs text-danger">Couldn’t save. Refresh the policy before retrying.</p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" disabled={result.waiting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={result.waiting} variant={state === "stopped" ? "danger" : "primary"}>
              {state === "stopped" ? "Stop and cancel jobs" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** @internal */
export function WorkerPolicies() {
  const { operator, view } = useScreen()
  const { result, refresh } = useQuery(operator.detail({ ...view, id: "policies" }))
  const [editing, setEditing] = useState<Policy>()
  const rows = result._tag === "Success" ? result.value.filter(Schema.is(policy)) : []

  if (result._tag === "Failure") return <Button variant="ghost" onClick={refresh}>Retry worker policies</Button>
  if (!rows.length) return null

  return (
    <section className="mx-3 mt-4 rounded-lg border border-hairline @min-[720px]:mx-[22px]">
      <h2 className="px-3 py-2 text-xs font-medium text-fg-muted">Application workers</h2>
      {rows.map((item) => (
        <div
          key={item.app}
          className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t border-hairline px-3 py-2.5 text-xs @min-[680px]:grid-cols-[1fr_96px_1fr_1fr_auto]"
        >
          <span className="truncate text-[13px] font-medium">{item.name}</span>
          <span className="flex items-center gap-1.5 text-fg-muted">
            <span
              className={item.state === "active"
                ? "size-1.5 rounded-full bg-success"
                : "size-1.5 rounded-full bg-warning"}
            />
            {states[item.state][0]}
          </span>
          <span className="text-fg-muted tabular-nums">
            {item.concurrency} slots · {item.capacity.toLocaleString()} jobs
          </span>
          <span className="text-fg-muted tabular-nums">
            {!item.startMinute && item.endMinute === 1440
              ? "All day"
              : clock(item.startMinute) + " – " + clock(item.endMinute) + " UTC"}
          </span>
          <Button
            className="col-start-2 row-span-3 row-start-1 @min-[680px]:col-auto @min-[680px]:row-auto"
            size="sm"
            aria-label={"Edit " + item.name + " worker policy"}
            onClick={() => setEditing(item)}
          >
            Edit
          </Button>
          {item.dispatch && (
            <span className="col-start-1 text-fg-muted tabular-nums @min-[680px]:col-span-4">
              {reasons[item.dispatch.reason]} · {item.dispatch.active} active leases · {item.dispatch.queued} queued
              {item.dispatch.oldestSeconds > 0 && " · oldest " + item.dispatch.oldestSeconds + "s"}
            </span>
          )}
        </div>
      ))}
      {editing && <Editor row={editing} close={() => setEditing(undefined)} />}
    </section>
  )
}
