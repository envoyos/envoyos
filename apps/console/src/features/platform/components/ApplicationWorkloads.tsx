/**
 * Shared storage reservations, schedules and recent runs of a registered or installed app.
 * @stability unstable
 * @since 0.0.1
 */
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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { CalendarIcon, HardDriveIcon, PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { setCapability, setQuota, setSchedule, workloadAtom } from "../atoms/workloads.ts"
import { type ApplicationRow, policyId } from "../model/application.ts"
import { gigabytes, quotaForm } from "../model/quotaForm.ts"
import type { Workload } from "../model/workload.ts"
import { WorkloadHistory } from "./WorkloadHistory.tsx"

const permissions = [
  ["storage", "Storage writes"],
  ["mcp", "MCP access"],
  ["search", "Search visibility"],
  ["apps", "Calls to and from other apps"]
] as const

const placeholder: Workload = {
  app: "",
  capabilities: permissions.map(([key]) => key),
  blocked: [],
  runs: [],
  storage: { stored: 2500000000, reserved: 125000000, limit: 10000000000 },
  schedules: ["Scheduled export", "Daily backup"].map((name) => ({
    id: name,
    name,
    revision: 1,
    paused: false,
    nextRun: null
  }))
}

function AccessControls({ app, workload }: { app: string; workload: Workload }) {
  const { notify } = useScreen()
  const write = useWrite(setCapability(app))
  const [pending, setPending] = useState("")

  const items = permissions.filter(([key]) => workload.capabilities.includes(key))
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
              disabled={write.pending}
              checked={!workload.blocked.includes(key)}
              onCheckedChange={(checked) => {
                setPending(label)
                void write.submit({ capability: key, blocked: !checked }).then((exit) => {
                  if (exit._tag === "Success") {
                    notify("Application access updated")
                  }
                })
              }}
            />
          </label>
        ))}
      </div>
      {write.failure && (
        <p role="alert" className="text-danger text-xs">
          {failureMessage(write.result) ?? "Couldn’t update " + pending + ". Sign in again and retry."}
        </p>
      )}
    </section>
  )
}

function QuotaDialog({ app, name, usage, close }: {
  app: string
  name: string
  usage: Workload["storage"]
  close: () => void
}) {
  const { notify } = useScreen()
  const write = useWrite(setQuota(app))
  const [previous] = useState(usage.limit)

  const minimum = usage.stored + usage.reserved
  const format = useFormat()

  const schema = quotaForm(minimum, format.bytes(minimum))
  const form = useForm({
    defaultValues: { limit: gigabytes(previous) },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const { limit } = Schema.decodeSync(schema)(value)
      if (limit === previous) return close()

      return write.submit({ previous, limit }).then((exit) => {
        if (exit._tag === "Failure") return

        notify("Storage limit updated")
        close()
      })
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>Edit storage limit</DialogTitle>
          <DialogDescription>
            Limit shared uploads for {name}. Stored files and pending uploads count toward the limit.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-2">
            <form.Field name="limit">
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>Limit in GB</FieldLabel>
                    <Input
                      inputMode="decimal"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </form.Field>
            <p className="text-xs text-fg-muted">Minimum {format.bytes(minimum)}</p>
            {write.failure && (
              <p role="alert" className="text-xs text-danger">
                {failureMessage(write.result) ??
                  "Couldn’t update the limit. Refresh usage and verify your owner session."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" disabled={write.pending} variant="ghost" />}>
              Cancel
            </DialogClose>
            <Button type="submit" loading={write.pending} disabled={write.pending}>Save limit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StorageUsage({ app, name, usage }: { app: string; name: string; usage: Workload["storage"] }) {
  const format = useFormat()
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
          <strong className="text-xl font-medium tracking-tight text-ink">{format.bytes(used)}</strong>
          <span className="text-xs text-fg-muted">of {format.bytes(limit)}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-selected" aria-hidden>
          <div
            className={"h-full rounded-full " + (available ? "bg-accent-solid" : "bg-danger")}
            style={{ width: (limit ? Math.min(100, used * 100 / limit) : 0) + "%" }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-fg-muted">
          <span>{available ? format.bytes(available) + " free" : limit ? "Storage full" : "Uploads disabled"}</span>
          {reserved > 0 && <span>{format.bytes(reserved)} reserved</span>}
        </div>
      </div>
      {editing && <QuotaDialog app={app} name={name} usage={usage} close={() => setEditing(false)} />}
    </ApplicationPanel>
  )
}

function Schedules({ app, workload, trace }: { app: string; workload: Workload; trace: (id: string) => string }) {
  const format = useFormat()
  const { notify } = useScreen()
  const change = useWrite(setSchedule(app))
  const [saving, setSaving] = useState("")

  const jobs = [...workload.schedules].sort((a, b) => (a.nextRun ?? Infinity) - (b.nextRun ?? Infinity))

  return (
    <ApplicationPanel
      title="Background jobs"
      icon={CalendarIcon}
      action={<WorkloadHistory runs={workload.runs} trace={trace} />}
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
                    : "Next run " + display("nextAt", job.nextRun, format).replace(/^Today /, "today ")}
                </span>
              )}
            </div>
            <Button
              size="sm"
              variant={job.paused ? "secondary" : "ghost"}
              aria-label={(job.paused ? "Resume " : "Pause ") + humanize(job.name)}
              loading={saving === job.id && change.pending}
              disabled={change.pending}
              onClick={() => {
                setSaving(job.id)
                void change.submit({ id: job.id, revision: job.revision, paused: !job.paused }).then((exit) => {
                  if (exit._tag === "Success") notify("Schedule updated")
                })
              }}
            >
              {job.paused ? <PlayIcon /> : <PauseIcon />}
              {job.paused ? "Resume" : "Pause"}
            </Button>
          </li>
        ))}
      </ul>
      {change.failure && (
        <p role="alert" className="px-4 pb-3 text-xs text-danger">
          {failureMessage(change.result) ??
            "Couldn’t update " + humanize(jobs.find((job) => job.id === saving)?.name ?? "the schedule") +
              ". Refresh and try again."}
        </p>
      )}
    </ApplicationPanel>
  )
}

function Resources({ app, name, workload, trace }: {
  app: string
  name: string
  workload: Workload | undefined
  trace: (id: string) => string
}) {
  if (!workload) {
    return (
      <Empty
        icon={<HardDriveIcon />}
        title="No resources to show"
        description="This app has no shared storage or scheduled jobs."
      />
    )
  }

  return (
    <div className="grid min-w-0 items-start gap-4 @min-[720px]:grid-cols-2">
      <StorageUsage app={app} name={name} usage={workload.storage} />
      {(workload.schedules.length > 0 || workload.runs.length > 0) && (
        <Schedules app={app} workload={workload} trace={trace} />
      )}
    </div>
  )
}

/**
 * An app's storage, schedules and recent runs. Controls address the installation ID, or the slug of a registered app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationResources({ app }: { app: ApplicationRow }) {
  const { href } = useScreen()

  const id = policyId(app)
  const trace = (key: string) => href("traces", key)

  return (
    <QueryState
      atom={workloadAtom(id)}
      name="resources"
      pending={
        <Skeleton loading label="Loading storage and schedules">
          <Resources app={id} name={app.name} workload={placeholder} trace={trace} />
        </Skeleton>
      }
    >
      {(workload) => <Resources app={id} name={app.name} workload={workload} trace={trace} />}
    </QueryState>
  )
}

/**
 * The capability switches of an app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationAccess({ app }: { app: ApplicationRow }) {
  const id = policyId(app)

  return (
    <QueryState
      atom={workloadAtom(id)}
      name="access settings"
      pending={
        <Skeleton loading label="Loading access settings">
          <AccessControls app={id} workload={placeholder} />
        </Skeleton>
      }
    >
      {(workload) =>
        workload
          ? <AccessControls app={id} workload={workload} />
          : <p>No access controls available for this app.</p>}
    </QueryState>
  )
}
