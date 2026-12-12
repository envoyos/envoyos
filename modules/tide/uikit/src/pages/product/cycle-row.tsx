import { useCallback, useState } from "react"

import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { CycleRow } from "@envoyos/tide-ui/tide/agent/cycle-row"
import { SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { CYCLES } from "../../docs/samples/tide.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Cycle row",
  group: "Settings",
  order: 2,
  lead:
    "One of the agent's cycles: what started it, from which client, when it ran, how it ended, what it wrote and its summary.",
  uses: ["date-fns"]
}

const ZONES = { "Europe/London": "London", "Asia/Kolkata": "Kolkata", "America/New_York": "New York" } as const

function Cycles() {
  const [zone, setZone] = useState<keyof typeof ZONES>("Europe/London")
  const change = useCallback((value: string | null) => setZone((value ?? "Europe/London") as keyof typeof ZONES), [])
  return (
    <div className="flex w-full max-w-[680px] flex-col gap-3">
      <DemoBar>
        <SegmentedControl size="sm" value={zone} onValueChange={change} aria-label="Time zone">
          {Object.entries(ZONES).map(([value, label]) => (
            <SegmentedControlItem key={value} value={value}>{label}</SegmentedControlItem>
          ))}
        </SegmentedControl>
      </DemoBar>
      <SettingsSection title="Cycles" description="The newest first.">
        <CycleRow cycle={CYCLES.running} timeZone={zone} />
        <CycleRow cycle={CYCLES.finished} timeZone={zone} />
        <CycleRow cycle={CYCLES.long} timeZone={zone} />
        <CycleRow cycle={CYCLES.abandoned} timeZone={zone} />
      </SettingsSection>
    </div>
  )
}

export default function CycleRowPage() {
  return (
    <Section title="States" lead="Running, finished, finished with a long summary, and left unfinished.">
      <Preview stage="beige" height="xl">
        <Cycles />
      </Preview>
      <Note>
        Times are in the owner's time zone; switch it above. The summary keeps its line breaks and folds past three
        lines behind Show all. A cycle running for 3 hours is left unfinished by the next start.
      </Note>
    </Section>
  )
}
