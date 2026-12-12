import type { ModelsStatus } from "@envoyos/tide-domain/api/ModelsApi"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { NumberInput } from "@envoyos/tide-ui/number-input"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { UsageBar } from "@envoyos/tide-ui/tide/settings/usage-bar"
import { toast } from "@envoyos/tide-ui/toast"
import { CalendarDaysIcon, SunIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import type { SettingsChange } from "../hooks/useSettingsChange.ts"
import { capDollars, dollars, spendWords } from "../model/ai.ts"

const SUN = <SunIcon />
const MONTH = <CalendarDaysIcon />
const MICROS = 1_000_000
const CURRENCY = { style: "currency", currency: "USD" } as const

function Spent({ label, spent, cap, colour }: {
  readonly label: string
  readonly spent: number
  readonly cap: number
  readonly colour: string
}) {
  const parts = useMemo(() => [{ key: label, label, value: spent, colour }], [colour, label, spent])
  return <UsageBar parts={parts} limit={cap} format={dollars} label={label} className="py-3.5" />
}

/**
 * Today's and the month's spend against their caps, and the caps in dollars: a day's from $0.50 to $100, a month's
 * from $1 up to the server's own cap.
 */
export function AiBudget({ status, settings, onChange }: {
  readonly status: ModelsStatus
  readonly settings: Settings
  readonly onChange: (change: SettingsChange) => Promise<boolean>
}) {
  const save = useCallback(async (next: Settings["spend"]) => {
    if (await onChange({ spend: next })) toast.success({ title: "Budget saved" })
  }, [onChange])
  const setDay = useCallback((value: number | null) => {
    if (value !== null && value !== settings.spend.dayUsd) void save({ ...settings.spend, dayUsd: value })
  }, [save, settings.spend])
  const setMonth = useCallback((value: number | null) => {
    if (value !== null && value !== settings.spend.monthUsd) void save({ ...settings.spend, monthUsd: value })
  }, [save, settings.spend])
  const serverCap = status.month.serverCapMicros / MICROS

  return (
    <SettingsSection title="Budget" description={spendWords(status)}>
      <Spent
        label="Spent today"
        spent={status.day.spentMicros}
        cap={status.day.capMicros}
        colour="var(--color-chart-1)"
      />
      <Spent
        label="Spent this month"
        spent={status.month.spentMicros}
        cap={status.month.capMicros}
        colour="var(--color-chart-2)"
      />
      <SettingsRow icon={SUN} title="Daily limit" description="Resets at midnight UTC." stack>
        <NumberInput
          aria-label="Day's budget in dollars"
          value={settings.spend.dayUsd}
          min={0.5}
          max={100}
          step={0.5}
          format={CURRENCY}
          onValueCommit={setDay}
          className="w-[176px]"
        />
      </SettingsRow>
      <SettingsRow
        icon={MONTH}
        title="Monthly limit"
        stack
        description={`Server limit: ${capDollars(status.month.serverCapMicros)}`}
      >
        <NumberInput
          aria-label="Month's budget in dollars"
          value={Math.min(settings.spend.monthUsd, serverCap)}
          min={1}
          max={serverCap}
          step={5}
          format={CURRENCY}
          onValueCommit={setMonth}
          className="w-[176px]"
        />
      </SettingsRow>
    </SettingsSection>
  )
}
