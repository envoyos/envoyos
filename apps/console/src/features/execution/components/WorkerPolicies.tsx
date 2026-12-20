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
import { Skeleton } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { AppMark } from "@envoyos/react-host/AppLabel"
import { RefreshFailed } from "../../../components/RefreshFailed.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { WorkerPoliciesSkeleton, workerRow } from "./WorkerPoliciesSkeleton.tsx"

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
  permission: "Missing permission",
  window: "Outside working hours",
  retry: "Waiting for retry time",
  capacity: "All workers busy",
  queued: "Waiting for a worker",
  unhealthy: "Application unavailable",
  paused: "Paused by policy",
  draining: "Finishing active work",
  stopped: "Stopped by policy"
} satisfies Record<typeof workerStatus.Type["reason"], string>

const states = {
  active: ["Active", "Start queued jobs during working hours."],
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
      end: clock(row.endMinute),
      // A policy that was never saved runs in UTC. Offer the owner's own zone for the first save.
      timezone: row.revision === 0 ? Intl.DateTimeFormat().resolvedOptions().timeZone : row.timezone
    },
    onSubmit: ({ value }) => {
      const current = {
        ...row,
        state,
        concurrency: Number(value.concurrency),
        capacity: Number(value.capacity),
        startMinute: minutes(value.start),
        endMinute: minutes(value.end),
        timezone: value.timezone.trim()
      }

      if (!Schema.is(workerPolicy.timezone)(current.timezone)) {
        setError("Enter a time zone such as America/New_York.")
        return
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
          <DialogDescription>Choose when jobs run and how many can run at once.</DialogDescription>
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
                    className="focus-ring rounded-md px-1 py-1.5 text-xs font-medium text-fg-muted hover:text-fg aria-pressed:bg-selected aria-pressed:text-ink motion-safe:transition-colors motion-safe:duration-150"
                    aria-pressed={state === key}
                    onClick={() => setState(key)}
                  >
                    {states[key][0]}
                  </button>
                ))}
              </div>
              <p
                aria-live="polite"
                className={"min-h-12 text-xs sm:min-h-8 " + (state === "stopped" ? "text-danger" : "text-fg-muted")}
              >
                {states[state][1]}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {([
                ["concurrency", "Concurrent jobs"],
                ["capacity", "Outstanding jobs"],
                ["start", "Start"],
                ["end", "End"],
                ["timezone", "Time zone"]
              ] as const).map(([name, label]) => (
                <form.Field name={name} key={name}>
                  {(field) => (
                    <label
                      className={"grid min-w-0 gap-1.5 text-xs font-medium" +
                        (name === "timezone" ? " col-span-full" : "")}
                    >
                      {label}
                      <Input
                        value={field.state.value}
                        inputMode={name === "concurrency" || name === "capacity" ? "numeric" : "text"}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    </label>
                  )}
                </form.Field>
              ))}
            </div>
            <p className="text-xs text-fg-muted">
              Start and end use the time zone. For all-day access, enter 00:00 and 24:00. Overnight hours are allowed.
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
            <Button
              type="submit"
              loading={result.waiting}
              disabled={result.waiting}
              variant={state === "stopped" ? "danger" : "primary"}
            >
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
  const loaded = AsyncResult.value(result)
  const rows = Option.match(loaded, { onNone: () => [], onSome: (value) => value.filter(Schema.is(policy)) })

  if (result._tag === "Initial") return <WorkerPoliciesSkeleton />
  if (Option.isNone(loaded)) {
    return (
      <div
        role="alert"
        className="mx-3 mt-4 flex min-h-24 flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline p-4 @min-[720px]:mx-[22px]"
      >
        <p>Couldn’t load worker settings.</p>
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  if (!rows.length) return null

  return (
    <section className="mx-3 mt-4 rounded-lg border border-hairline @min-[720px]:mx-[22px]">
      <h2 className="px-3 py-2 text-xs font-medium text-fg-muted">Application workers</h2>
      {result._tag === "Failure" && <RefreshFailed retry={refresh} />}
      <Skeleton id="queue-workers">
        {rows.map((item) => (
          <div key={item.app} className={workerRow}>
            <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
              <AppMark app={item.app} />
              <span className="truncate">{item.name}</span>
            </span>
            <StatusValue
              name={item.state === "active" && item.dispatch && !["idle", "running"].includes(item.dispatch.reason)
                ? reasons[item.dispatch.reason] :
                states[item.state][0]}
            />
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-fg-muted tabular-nums">
              {item.dispatch ?
                (
                  <>
                    <span>{item.dispatch.active} of {item.concurrency} active</span>
                    <span>{item.dispatch.queued} queued</span>
                  </>
                ) :
                <span>{item.concurrency} at once</span>}
              {(item.startMinute !== 0 || item.endMinute !== 1440) && (
                <span>{clock(item.startMinute)} to {clock(item.endMinute)} {item.timezone}</span>
              )}
            </span>
            <Button
              className="col-start-2 row-span-3 row-start-1 @min-[620px]:col-auto @min-[620px]:row-auto"
              variant="secondary"
              size="sm"
              aria-label={"Edit " + item.name + " worker policy"}
              onClick={() => setEditing(item)}
            >
              Edit
            </Button>
          </div>
        ))}
      </Skeleton>
      {editing && <Editor row={editing} close={() => setEditing(undefined)} />}
    </section>
  )
}
