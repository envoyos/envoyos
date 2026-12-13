/**
 * Shared storage reservations and product-owned schedules.
 * @stability unstable
 * @since 0.0.1
 */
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
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, type Entry, keyOf, title } from "../../../lib/records.ts"

import { WorkloadHistory } from "./WorkloadHistory.tsx"

const permissions = { storage: "Storage writes", mcp: "MCP access", search: "Search visibility" } as const

function AccessControls({ app, row }: { app: string; row: Entry }) {
  const { operator, view } = useScreen()
  const { submit, result } = useMutation(operator.command("setCapability"))
  const [pending, setPending] = useState("")
  useSavedChange(Boolean(pending) && result._tag === "Success" && !result.waiting, "Application access updated", () => {
    if (operator.preview) operator.detail(view).invalidate()
    setPending("")
  })
  const blocked = Array.isArray(row.blocked) ? row.blocked : []
  const supported = Array.isArray(row.capabilities) ? row.capabilities : []
  const items = Object.entries(permissions).filter(([key]) => supported.includes(key))
  if (!items.length) return null
  return (
    <section className="grid gap-3 rounded-lg border border-hairline p-4">
      <h3 className="font-medium">Application access</h3>
      <div className="grid gap-3 @min-[640px]:grid-cols-3">
        {items.map(([key, label]) => (
          <label className="flex items-center justify-between gap-3 bg-field rounded-md px-3 py-2.5" key={key}>
            {label}
            <Switch
              size="sm"
              disabled={result.waiting}
              checked={!blocked.includes(key)}
              onCheckedChange={(checked) => {
                setPending(label)
                submit({ row: { app, capability: key, blocked: !checked }, key: crypto.randomUUID(), value: "" })
              }}
            />
          </label>
        ))}
      </div>
      {result._tag === "Failure" && (
        <p role="alert" className="text-danger text-xs">Could not update {pending}. Verify your session and retry.</p>
      )}
    </section>
  )
}

const storage = Schema.Struct({ stored: Schema.Int, reserved: Schema.Int, limit: Schema.Int })
const schedules = Schema.Array(
  Schema.Struct({
    name: Schema.String,
    enabled: Schema.Boolean,
    paused: Schema.Boolean,
    nextRun: Schema.NullOr(Schema.Int)
  })
)
const amount = Schema.String.check(Schema.isPattern(/^\d+(?:\.\d{1,9})?$/))

function gigabytes(value: number) {
  return Math.floor(value / 1e9) + ("." + String(value % 1e9).padStart(9, "0")).replace(/\.?0+$/, "")
}

function QuotaDialog({ app, usage, close }: { app: Entry; usage: typeof storage.Type; close: () => void }) {
  const { operator, view } = useScreen()
  const { result, submit } = useMutation(operator.command("quota"))
  const [previous] = useState(usage.limit)
  const [started, setStarted] = useState(false)
  const [error, setError] = useState("")
  const minimum = usage.stored + usage.reserved
  const form = useForm({
    defaultValues: { limit: gigabytes(previous) },
    onSubmit: ({ value }) => {
      const input = value.limit.trim()
      const [whole, fraction = ""] = input.split(".")
      const limit = Number(whole + fraction.padEnd(9, "0"))

      if (!Schema.is(amount)(input) || !Number.isSafeInteger(limit)) {
        return setError("Enter a valid limit in GB with up to nine decimal places.")
      }

      if (limit < minimum) return setError("The minimum is " + gigabytes(minimum) + " GB including reservations.")
      if (limit === previous) return close()

      setError("")
      setStarted(true)
      submit({ row: { app: keyOf(app), previous, limit }, key: crypto.randomUUID(), value: "" })
    }
  })

  useSavedChange(started && !result.waiting && result._tag === "Success", "Storage limit updated", () => {
    if (operator.preview) operator.detail(view).invalidate()
    close()
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>Edit storage limit</DialogTitle>
          <DialogDescription>
            Limit shared uploads for {title(app)}. Stored files and pending uploads count toward the limit.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-2">
            <form.Field name="limit">
              {(field) => (
                <label className="grid gap-2 text-left">
                  Limit in GB
                  <Input
                    inputMode="decimal"
                    value={field.state.value}
                    aria-invalid={!!error}
                    onChange={(event) => {
                      setError("")
                      field.handleChange(event.target.value)
                    }}
                  />
                </label>
              )}
            </form.Field>
            <p className="text-xs text-fg-muted">Minimum {gigabytes(minimum)} GB</p>
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            {result._tag === "Failure" && !result.waiting && (
              <p role="alert" className="text-xs text-danger">
                Couldn’t update the limit. Refresh usage and verify your owner session.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" disabled={result.waiting} variant="ghost" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={result.waiting}>{result.waiting ? "Saving…" : "Save limit"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StorageUsage({ app, usage }: { app: Entry; usage: typeof storage.Type }) {
  const [editing, setEditing] = useState(false)
  const { limit, reserved, stored } = usage
  const available = Math.max(0, limit - stored - reserved)
  const parts = [
    ["Stored", stored, "bg-accent-solid"],
    ["Reserved", reserved, "bg-teal-500"],
    ["Available", available, "bg-selected"]
  ] as const

  return (
    <section className="min-w-0 rounded-lg border border-hairline p-4">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Shared storage</h3>
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit limit</Button>
      </header>
      <div className="mt-3 flex flex-wrap items-baseline gap-1.5 tabular-nums">
        <strong className="text-xl font-medium tracking-tight">{bytes(stored + reserved)}</strong>
        <span className="text-xs text-fg-muted">of {bytes(limit)}</span>
      </div>
      <div className="mt-3 mb-4 flex h-2 overflow-hidden rounded-full bg-selected" aria-hidden>
        {parts.map(([label, value, color]) => <span key={label} className={color} style={{ flexGrow: value }} />)}
      </div>
      <dl className="flex flex-wrap justify-between gap-3 text-xs">
        {parts.map(([label, value, color]) => (
          <div key={label}>
            <dt className="flex items-center gap-1.5 text-fg-muted">
              <span className={"size-2 rounded-sm " + color} />
              {label}
            </dt>
            <dd className="mt-1 tabular-nums">{bytes(value)}</dd>
          </div>
        ))}
      </dl>
      {editing && <QuotaDialog app={app} usage={usage} close={() => setEditing(false)} />}
    </section>
  )
}

/**
 * Show product schedules separately from workflow schedules.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationWorkloads({ app, trace }: { app: Entry; trace: (id: string) => string }) {
  const { operator, view } = useScreen()
  const change = useMutation(operator.command("setSchedule"))
  const [saving, setSaving] = useState("")
  useSavedChange(
    Boolean(saving) && change.result._tag === "Success" && !change.result.waiting,
    "Schedule updated",
    () => {
      if (operator.preview) operator.detail(view).invalidate()
      setSaving("")
    }
  )
  const { result, refresh } = useQuery(operator.detail(view))
  const row = result._tag === "Success" ? result.value.find((item) => item.app === keyOf(app)) : undefined
  const capabilities = row?.capabilities ?? app.capabilities
  const jobs = Schema.is(schedules)(row?.schedules)
    ? row.schedules.toSorted((a, b) => (a.nextRun ?? Infinity) - (b.nextRun ?? Infinity))
    : []

  return (
    <>
      {Array.isArray(capabilities) && capabilities.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {capabilities.map((item) => (
            <span key={item} className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-muted capitalize wrap-anywhere">
              {item}
            </span>
          ))}
        </div>
      )}
      {result._tag === "Initial" && <p role="status" className="text-fg-muted">Loading storage and schedules…</p>}
      {result._tag === "Failure" && (
        <p role="alert" className="flex items-center gap-2 text-fg-muted">
          Storage and schedules unavailable.<Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
        </p>
      )}
      {row && (
        <div className={"grid min-w-0 gap-4 " + (jobs.length ? "@min-[720px]:grid-cols-2" : "")}>
          {Schema.is(storage)(row?.storage) && <StorageUsage app={app} usage={row.storage} />}
          {jobs.length > 0 && (
            <section className="min-w-0 rounded-lg border border-hairline">
              <header className="flex items-center justify-between gap-2 p-4">
                <h3 className="font-medium">
                  Background jobs <span className="text-fg-muted">({jobs.length})</span>
                </h3>
                <span className="text-xs text-fg-muted">
                  {jobs.filter((job) => job.enabled && !job.paused).length} active
                </span>
              </header>
              <ul className="max-h-60 divide-y divide-hairline overflow-auto px-4 pb-2">
                {jobs.map((job) => (
                  <li
                    key={job.name}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="grid gap-0.5">
                      <span className="font-mono wrap-anywhere">{job.name}</span>
                      <span className="text-fg-muted tabular-nums">
                        {!job.enabled
                          ? "Disabled by environment"
                          : job.paused
                          ? "Paused"
                          : "Next run · " + display("nextAt", job.nextRun)}
                      </span>
                    </div>
                    {job.enabled && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={(job.paused ? "Resume " : "Pause ") + job.name}
                        disabled={change.result.waiting}
                        onClick={() => {
                          setSaving(job.name)
                          change.submit({
                            row: { app: keyOf(app), name: job.name, paused: !job.paused },
                            key: crypto.randomUUID(),
                            value: ""
                          })
                        }}
                      >
                        {saving === job.name && change.result.waiting ? "Saving…" : job.paused ? "Resume" : "Pause"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {change.result._tag === "Failure" && (
                <p role="alert" className="px-4 pb-3 text-xs text-danger">
                  Could not update {saving}. Refresh and try again.
                </p>
              )}
            </section>
          )}
        </div>
      )}
      {row && <AccessControls app={keyOf(app)} row={row} />}
      <WorkloadHistory runs={row?.runs} trace={trace} />
    </>
  )
}
