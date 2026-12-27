/**
 * The jobs an app runs on a schedule, with pause and history.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CalendarIcon, PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { setSchedule } from "../atoms/workloads.ts"
import type { Workload } from "../model/workload.ts"
import { WorkloadHistory } from "./WorkloadHistory.tsx"

/**
 * The next job first, and a paused one last.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackgroundJobs({ app, workload }: { app: string; workload: Workload }) {
  const format = useFormat()
  const { href, notify } = useScreen()
  const change = useWrite(setSchedule(app))
  const [saving, setSaving] = useState("")

  const jobs = [...workload.schedules].sort((a, b) => (a.nextRun ?? Infinity) - (b.nextRun ?? Infinity))

  return (
    <ApplicationPanel
      title="Background jobs"
      icon={CalendarIcon}
      action={<WorkloadHistory runs={workload.runs} trace={(id) => href("traces", id)} />}
    >
      {!jobs.length && <p className="p-4 text-fg-muted">No scheduled jobs</p>}
      <ul className="divide-y divide-hairline">
        {jobs.map((job) => (
          <li key={job.id} className="flex min-h-[61px] items-center justify-between gap-3 px-4 py-3">
            <div className="grid min-w-0 gap-0.5">
              <span className="truncate" title={job.name}>{humanize(job.name)}</span>
              {job.paused ? <StatusValue name="Paused" /> : (
                <span className="text-xs text-fg-muted tabular-nums">
                  {job.nextRun === null
                    ? "Scheduled"
                    : "Next run " +
                      format.when(job.nextRun, Date.now()).replace(/^(Today|Tomorrow)/, (day) => day.toLowerCase())}
                </span>
              )}
            </div>
            <Button
              size="sm"
              variant="ghost"
              aria-label={(job.paused ? "Resume " : "Pause ") + humanize(job.name)}
              loading={saving === job.id && change.pending}
              disabled={change.pending}
              onClick={() => {
                setSaving(job.id)
                void change.submit({ id: job.id, revision: job.revision, paused: !job.paused }).then((exit) => {
                  if (exit._tag === "Success") notify(job.paused ? "Job resumed" : "Job paused")
                })
              }}
            >
              {job.paused ? <PlayIcon /> : <PauseIcon />}
              {job.paused ? "Resume" : "Pause"}
            </Button>
          </li>
        ))}
      </ul>
      {change.message() && <p role="alert" className="px-4 pb-3 text-xs text-danger-fg">{change.message()}</p>}
    </ApplicationPanel>
  )
}
