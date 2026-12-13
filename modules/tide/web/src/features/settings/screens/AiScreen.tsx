import { useAtomValue } from "@effect/atom-react/Hooks"
import { ModelsStatus, type SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import { ModelJob } from "@envoyos/tide-domain/models/Jobs"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { Switch } from "@envoyos/tide-ui/switch"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { KeyRoundIcon, SparklesIcon } from "lucide-react"
import { useCallback } from "react"
import { modelsStatusAtom } from "../../../atoms/models.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { modelsUrl } from "../../../lib/api/origins.ts"
import { modelsSpendAtom } from "../atoms/settings.ts"
import { AiBudget } from "../components/AiBudget.tsx"
import { AiJobs } from "../components/AiJobs.tsx"
import { Loaded } from "../components/Loaded.tsx"
import { SpendByDay } from "../components/SpendByDay.tsx"
import { useSettingsChange } from "../hooks/useSettingsChange.ts"

const SPARKLES = <SparklesIcon />
const KEY = <KeyRoundIcon />

const SAMPLE_STATUS = new ModelsStatus({
  on: true,
  keyPresent: true,
  draftModel: "claude-sonnet-5-5",
  smallModel: "claude-haiku-5-5",
  day: { spentMicros: 0, capMicros: 8_000_000 },
  month: { spentMicros: 0, capMicros: 150_000_000, serverCapMicros: 150_000_000 },
  jobs: ModelJob.literals.map((job) => ({ job, on: true, check: { _tag: "Ok" } as const }))
})

const NO_ROWS: ReadonlyArray<SpendRow> = []
const renderSpend = (rows: ReadonlyArray<SpendRow>) => <SpendByDay rows={rows} />

/**
 * The server's models: on or off (and what's missing without a key), today's and the month's spend against the caps
 * with the caps to change, a switch per job grouped by when it stops, and the last 30 days of spend by day and job.
 */
export function AiScreen() {
  const settings = useAtomValue(settingsAtom)
  const renderStatus = useCallback(
    (status: ModelsStatus) =>
      AsyncResult.isSuccess(settings) ? <AiSettings status={status} saved={settings.value} /> : null,
    [settings]
  )
  return (
    <>
      <Loaded atom={modelsStatusAtom} sample={SAMPLE_STATUS} what="the models' status">{renderStatus}</Loaded>
      <SettingsSection title="Spend by day" description="Last 30 days, UTC.">
        <Loaded atom={modelsSpendAtom} sample={NO_ROWS} what="what the models spent">
          {renderSpend}
        </Loaded>
      </SettingsSection>
    </>
  )
}

function AiSettings({ status, saved }: { readonly status: ModelsStatus; readonly saved: Settings }) {
  const { settings, change } = useSettingsChange(saved)
  const setOn = useCallback(async (on: boolean) => {
    if (await change({ models: { ...settings.models, on } })) {
      toast.success({ title: on ? "tide's models are on" : "tide's models are off" })
    }
  }, [change, settings.models])

  // One box for the skeleton to measure, spaced as the frame spaces its sections.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <SettingsSection title="Models">
        <SettingsRow
          icon={SPARKLES}
          title="Enable AI"
          description={status.keyPresent
            ? `${status.draftModel} for writing, ${status.smallModel} for sorting.`
            : "AI requires both model profiles and server access."}
        >
          <Switch
            aria-label="Enable AI"
            checked={status.keyPresent && settings.models.on}
            disabled={!status.keyPresent}
            onCheckedChange={setOn}
          />
        </SettingsRow>
        <SettingsRow
          icon={KEY}
          title="Provider keys"
          description="Configure writing and sorting models in the envoyos console."
        >
          <a className="text-sm font-medium hover:underline" href={modelsUrl} target="_blank" rel="noreferrer">
            Manage models
          </a>
        </SettingsRow>
      </SettingsSection>
      <AiBudget status={status} settings={settings} onChange={change} />
      <AiJobs status={status} settings={settings} onChange={change} />
    </div>
  )
}
