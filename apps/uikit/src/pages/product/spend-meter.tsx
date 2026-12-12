import { useMemo, useState } from "react"

import { SessionHeader } from "../../examples/tide/home/session-header.tsx"
import { SpendMeter } from "../../examples/tide/home/spend-meter.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Spend meter",
  group: "Home",
  order: 2,
  lead: "The server's models' spend in Home's header, from 80% of the day's or the month's budget.",
  uses: []
}

const DAY_CAP = 8_000_000
const MONTH_CAP = 150_000_000

const READINGS = {
  near: {
    day: { spentMicros: 6_560_000, capMicros: DAY_CAP },
    month: { spentMicros: 41_000_000, capMicros: MONTH_CAP }
  },
  day: { day: { spentMicros: DAY_CAP, capMicros: DAY_CAP }, month: { spentMicros: 52_000_000, capMicros: MONTH_CAP } },
  month: {
    day: { spentMicros: 3_100_000, capMicros: DAY_CAP },
    month: { spentMicros: MONTH_CAP, capMicros: MONTH_CAP }
  },
  under: { day: { spentMicros: 900_000, capMicros: DAY_CAP }, month: { spentMicros: 12_000_000, capMicros: MONTH_CAP } }
} as const

const OPTIONS = [
  ["near", "82% of today"],
  ["day", "Today's spent"],
  ["month", "The month's spent"],
  ["under", "Under 80%"]
] as const

const LINE = { tone: "ok", words: "Last cycle 2 hours ago, 12 suggestions" } as const

function Readings() {
  const [reading, setReading] = useState<keyof typeof READINGS>("near")
  const { day, month } = READINGS[reading]
  const spend = useMemo(() => <SpendMeter day={day} month={month} />, [day, month])
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Spend" options={OPTIONS} value={reading} onChange={setReading} />
      </DemoBar>
      <SessionHeader lastCycle={LINE} spend={spend} />
    </div>
  )
}

export default function SpendMeterPage() {
  return (
    <Section
      title="In the session header"
      lead="Switch the spend: the meter shows from 80%, and says when models pause."
    >
      <Preview stage="beige" height="sm">
        <Readings />
      </Preview>
      <Note>
        Below 80% of both budgets it draws nothing. The fuller of the day and the month is the one it reads; once one is
        spent it says the models are paused and until when. On Home it opens Settings, AI.
      </Note>
    </Section>
  )
}
