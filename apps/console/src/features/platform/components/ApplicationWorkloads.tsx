/**
 * Shared storage reservations, schedules and recent runs of a registered or installed app.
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
import { Empty } from "@envoyos/ui/empty"
import { CalendarIcon, HardDriveIcon, PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, type Entry, humanize, title } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"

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
  if (!items.length) return <p className="text-fg-muted">This app has no access settings.</p>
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
        <p role="alert" className="text-danger text-xs">Couldn’t update {pending}. Sign in again and retry.</p>
      )}
    </section>
  )
}

const storage = Schema.Struct({ stored: Schema.Int, reserved: Schema.Int, limit: Schema.Int })
const schedules = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    revision: Schema.Int,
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
      submit({ row: { app: serviceApp(app).id, previous, limit }, key: crypto.randomUUID(), value: "" })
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
            <Button type="submit" loading={result.waiting} disabled={result.waiting}>Save limit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StorageUsage({ app, usage }: { app: Entry; usage: typeof storage.Type }) {
  const [editing, setEditing] = useState(false)
  const { limit, reserved, stored } = usage
  const used = stored + reserved
  const available = Math.max(0, limit - used)

  return (
    <ApplicationPanel
      title="Shared storage"
      icon={HardDriveIcon}
      action={<Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit limit</Button>}
    >
      <div className="grid min-h-[122px] content-between gap-3 p-4 tabular-nums">
        <div className="flex flex-wrap items-baseline gap-1.5">
          <strong className="text-xl font-medium tracking-tight text-ink">{bytes(used)}</strong>
          <span className="text-xs text-fg-muted">of {bytes(limit)}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-selected" aria-hidden>
          <div
            className={"h-full rounded-full " + (available ? "bg-accent-solid" : "bg-danger")}
            style={{ width: (limit ? Math.min(100, used * 100 / limit) : 0) + "%" }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-fg-muted">
          <span>{available ? bytes(available) + " free" : limit ? "Storage full" : "Uploads disabled"}</span>
          {reserved > 0 && <span>{bytes(reserved)} reserved</span>}
        </div>
      </div>
      {editing && <QuotaDialog app={app} usage={usage} close={() => setEditing(false)} />}
    </ApplicationPanel>
  )
}

/**
 * Show an app's storage, schedules and recent runs. Controls address the installation ID, or the app ID of a
 * registered app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationWorkloads({ app, trace, settings = false }: {
  app: Entry
  trace: (id: string) => string
  settings?: boolean
}) {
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
  const { id } = serviceApp(app)
  const loading = result._tag === "Initial"
  const row: Entry | undefined = loading
    ? {
      capabilities: Object.keys(permissions),
      storage: { stored: 2500000000, reserved: 125000000, limit: 10000000000 },
      schedules: ["Scheduled export", "Daily backup"].map((name) => ({
        id: name,
        name,
        revision: 1,
        paused: false,
        nextRun: Date.now()
      }))
    }
    : result._tag === "Success"
    ? result.value.find((item) => item.app === id)
    : undefined
  if (settings) {
    if (result._tag === "Failure") return <Button variant="ghost" onClick={refresh}>Retry access settings</Button>
    if (!row) return <p>No access controls available for this app.</p>
    return (
      <Skeleton loading={loading} label="Loading access settings">
        <AccessControls app={id} row={row} />
      </Skeleton>
    )
  }

  if (result._tag === "Failure") {
    return (
      <p role="alert" className="flex items-center gap-2 text-fg-muted">
        Couldn’t load resources. <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
      </p>
    )
  }
  const jobs = Schema.is(schedules)(row?.schedules)
    ? [...row.schedules].sort((a, b) => (a.nextRun ?? Infinity) - (b.nextRun ?? Infinity))
    : []
  const usage = Schema.is(storage)(row?.storage) ? row.storage : undefined
  const history = Array.isArray(row?.runs) && row.runs.length > 0
  if (!usage && !jobs.length && !history) {
    return (
      <Empty
        icon={<HardDriveIcon />}
        title="No resources to show"
        description="This app has no shared storage or scheduled jobs."
      />
    )
  }

  return (
    <Skeleton loading={loading} label="Loading storage and schedules">
      <div className="grid min-w-0 items-start gap-4 @min-[720px]:grid-cols-2">
        {usage && <StorageUsage app={app} usage={usage} />}
        {(jobs.length > 0 || history) && (
          <ApplicationPanel
            title="Background jobs"
            icon={CalendarIcon}
            action={loading
              ? <Button size="sm" variant="secondary">History</Button>
              : <WorkloadHistory runs={row?.runs} trace={trace} />}
          >
            {!jobs.length && <p className="p-4 text-xs text-fg-muted">No scheduled jobs</p>}
            <ul className="divide-y divide-hairline">
              {jobs.map((job) => (
                <li key={job.id} className="flex min-h-[61px] items-center justify-between gap-3 px-4 py-3">
                  <div className="grid min-w-0 gap-0.5">
                    <span className="truncate" title={job.name}>{humanize(job.name)}</span>
                    {job.paused ? <StatusValue name="Paused" /> : (
                      <span className="text-xs text-fg-muted tabular-nums">
                        {job.nextRun === null
                          ? "Scheduled"
                          : "Next run " + display("nextAt", job.nextRun).replace(/^Today /, "today ")}
                      </span>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant={job.paused ? "secondary" : "ghost"}
                    aria-label={(job.paused ? "Resume " : "Pause ") + humanize(job.name)}
                    loading={saving === job.id && change.result.waiting}
                    disabled={change.result.waiting}
                    onClick={() => {
                      setSaving(job.id)
                      change.submit({
                        row: { app: id, id: job.id, revision: job.revision, paused: !job.paused },
                        key: crypto.randomUUID(),
                        value: ""
                      })
                    }}
                  >
                    {job.paused ? <PlayIcon /> : <PauseIcon />}
                    {job.paused ? "Resume" : "Pause"}
                  </Button>
                </li>
              ))}
            </ul>
            {change.result._tag === "Failure" && (
              <p role="alert" className="px-4 pb-3 text-xs text-danger">
                Couldn’t update{" "}
                {humanize(jobs.find((job) => job.id === saving)?.name ?? "the schedule")}. Refresh and try again.
              </p>
            )}
          </ApplicationPanel>
        )}
      </div>
    </Skeleton>
  )
}
