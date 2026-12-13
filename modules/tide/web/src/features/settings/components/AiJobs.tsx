import type { ModelsStatus } from "@envoyos/tide-domain/api/ModelsApi"
import { JOBS, type JobTier, type ModelJob } from "@envoyos/tide-domain/models/Jobs"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { Switch } from "@envoyos/tide-ui/switch"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import { useCallback, useMemo } from "react"
import type { SettingsChange } from "../hooks/useSettingsChange.ts"
import { jobGroups, type JobRow } from "../model/ai.ts"

const WHEN: Readonly<Record<JobTier, string>> = {
  3: "What you ask for. Stops only when the budget is spent.",
  2: "Keeps things moving between your agent's cycles. Stops at 85% of the day's budget.",
  1: "Can wait. Stops at 60% of the day's budget."
}

function Job({ row, models, onSwitch }: {
  readonly row: JobRow
  /** Whether the models as a whole are on. */
  readonly models: boolean
  readonly onSwitch: (job: ModelJob, on: boolean) => void
}) {
  const change = useCallback((on: boolean) => onSwitch(row.job, on), [onSwitch, row.job])
  return (
    <SettingsRow
      title={
        <>
          {row.label}
          <span className="text-[13px] font-normal text-fg-muted">{row.words}</span>
        </>
      }
      description={row.description}
    >
      <Switch aria-label={row.label} checked={row.on} disabled={row.later || !models} onCheckedChange={change} />
    </SettingsRow>
  )
}

/**
 * A switch per job, grouped by when each stops as spend nears the caps: what you ask for, what runs between cycles,
 * and what can wait. Each says its state in words; jobs a later phase builds show switched off, "Coming later".
 */
export function AiJobs({ status, settings, onChange }: {
  readonly status: ModelsStatus
  readonly settings: Settings
  readonly onChange: (change: SettingsChange) => Promise<boolean>
}) {
  // The switches follow the settings as changed here; the words follow what the server said.
  const groups = useMemo(() =>
    jobGroups({
      jobs: status.jobs.map((each) => ({ ...each, on: !settings.models.off.includes(each.job) }))
    }), [settings.models.off, status.jobs])
  const models = !status.paused && settings.models.on
  const onSwitch = useCallback(async (job: ModelJob, on: boolean) => {
    const off = on ? settings.models.off.filter((each) => each !== job) : [...settings.models.off, job]
    if (await onChange({ models: { ...settings.models, off } })) {
      toast.success({ title: on ? "Switched on" : "Switched off" })
    }
  }, [onChange, settings.models])

  return (
    <SettingsSection title="Jobs">
      {groups.map((group) => (
        <div key={group.tier} className="flex flex-col not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]">
          <div className="grid gap-0.5 pt-4 pb-1">
            <h3 className="text-[13px] leading-[18px] font-semibold text-fg">{group.title}</h3>
            <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">{WHEN[group.tier]}</p>
          </div>
          {group.jobs.map((row) => (
            <Job
              key={row.job}
              row={row}
              models={models && (JOBS[row.job].role === "small" ? status.classification : status.drafting)}
              onSwitch={onSwitch}
            />
          ))}
        </div>
      ))}
    </SettingsSection>
  )
}
