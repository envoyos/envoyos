import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { ModelsStatus, type SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import { ModelJob } from "@envoyos/tide-domain/models/Jobs"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { Switch } from "@envoyos/tide-ui/switch"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { KeyRoundIcon, SparklesIcon } from "lucide-react"
import { useCallback, useEffect } from "react"
import { modelsStatusAtom } from "../../../atoms/models.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { appName, setupUrl } from "../../../lib/api/origins.ts"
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
  drafting: true,
  classification: true,
  paused: false,
  draftModel: "claude-sonnet-5-5",
  smallModel: "claude-haiku-5-5",
  day: { spentMicros: 0, capMicros: 8_000_000 },
  month: { spentMicros: 0, capMicros: 150_000_000 },
  jobs: ModelJob.literals.map((job) => ({ job, on: true, check: { _tag: "Ok" } as const }))
})

const NO_ROWS: ReadonlyArray<SpendRow> = []
const renderSpend = (rows: ReadonlyArray<SpendRow>) => <SpendByDay rows={rows} />

export function AiScreen() {
  const refreshStatus = useAtomRefresh(modelsStatusAtom)
  const refreshSpend = useAtomRefresh(modelsSpendAtom)
  useEffect(() => {
    const refresh = () => {
      refreshStatus()
      refreshSpend()
    }
    window.addEventListener("focus", refresh)
    return () => window.removeEventListener("focus", refresh)
  }, [refreshStatus, refreshSpend])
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
      toast.success({ title: appName + (on ? " AI is on" : " AI is off") })
    }
  }, [change, settings.models])

  const available = !status.paused && (status.drafting || status.classification)
  // One box for the skeleton to measure, spaced as the frame spaces its sections.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <SettingsSection title="Models">
        <SettingsRow
          icon={SPARKLES}
          title="Enable AI"
          description={status.paused ? "AI is paused for this installation or application." : available
            ? "Use assigned models for the jobs you choose below."
            : "Connect a provider and assign a model to get started."}
        >
          <Switch
            aria-label="Enable AI"
            checked={available && settings.models.on}
            disabled={!available}
            onCheckedChange={setOn}
          />
        </SettingsRow>
        <ModelRole title="Drafting" model={status.drafting ? status.draftModel : null} />
        <ModelRole title="Classification" model={status.classification ? status.smallModel : null} />
      </SettingsSection>
      <AiBudget status={status} />
      <AiJobs status={status} settings={settings} onChange={change} />
    </div>
  )
}

function ModelRole({ title, model }: { readonly title: string; readonly model: string | null }) {
  return (
    <SettingsRow icon={KEY} title={title} description={model ?? "Assign an active model profile in Console."}>
      <a className="shrink-0 text-sm font-medium hover:underline" href={setupUrl} target="_blank" rel="noreferrer">
        {model ? "Manage" : "Set up"} ↗
      </a>
    </SettingsRow>
  )
}
