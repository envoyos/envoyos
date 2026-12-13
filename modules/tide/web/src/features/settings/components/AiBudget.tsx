import type { ModelsStatus } from "@envoyos/tide-domain/api/ModelsApi"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { UsageBar } from "@envoyos/tide-ui/tide/settings/usage-bar"
import { CalendarDaysIcon } from "lucide-react"
import { useMemo } from "react"
import { budgetsUrl } from "../../../lib/api/origins.ts"
import { dollars, spendWords } from "../model/ai.ts"

const MONTH = <CalendarDaysIcon />

function Spent({ label, spent, cap, colour }: {
  readonly label: string
  readonly spent: number
  readonly cap: number | null
  readonly colour: string
}) {
  const parts = useMemo(() => [{ key: label, label, value: spent, colour }], [colour, label, spent])
  if (cap === null || cap === 0) return null
  return <UsageBar parts={parts} limit={cap} format={dollars} label={label} className="py-3.5" />
}

export function AiBudget({ status }: { readonly status: ModelsStatus }) {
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
      <SettingsRow
        icon={MONTH}
        title="Application limits"
        description="Daily and monthly limits reset at midnight UTC."
      >
        <a className="shrink-0 text-sm font-medium hover:underline" href={budgetsUrl} target="_blank" rel="noreferrer">
          Manage budgets ↗
        </a>
      </SettingsRow>
    </SettingsSection>
  )
}
