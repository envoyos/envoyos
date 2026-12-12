import { useCallback, useState } from "react"
import { BriefFacts } from "../../examples/domain/brief/Brief.ts"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { toast } from "@envoyos/ui/toast"
import { PlayIcon } from "lucide-react"
import { BriefCard } from "../../examples/tide/home/brief-card.tsx"
import { type CycleLine, SessionHeader } from "../../examples/tide/home/session-header.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { REFS } from "../../docs/samples/accounts.ts"
import { BRIEF_FACTS } from "../../docs/samples/tide.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Home session",
  group: "Home",
  order: 1,
  lead: "The Suggestions session header and a standalone example of the daily brief.",
  uses: ["@ui-sdk/react/collapsible"]
}

const LINES: Readonly<Record<CycleLine["tone"], CycleLine>> = {
  ok: { tone: "ok", words: "Last cycle 2 hours ago, 12 suggestions" },
  running: { tone: "running", words: "Your agent is working now" },
  missed: { tone: "missed", words: "No cycle for 9 hours. Is T3 Code running?" },
  none: { tone: "none", words: "No cycle yet. Connect your agent in Settings." }
}

const RING = <Badge tone="outline">3 of 7 done</Badge>
const SPEND = <Badge tone="neutral">$0.42 today</Badge>
const run = () => toast.success({ title: "Cycle started" })
const ACTION = (
  <Button variant="outline" size="sm" onClick={run}>
    <PlayIcon aria-hidden="true" />
    Run a cycle
  </Button>
)
const WRITTEN = BRIEF_FACTS.map((fact, index) =>
  index === 0 ?
    new BriefFacts({
      ...fact,
      text: "Mira asked how you test typed errors. The personal account had a quiet night otherwise."
    }) :
    fact
)

function HeaderStates() {
  const [tone, setTone] = useState<CycleLine["tone"]>("ok")
  const [slots, setSlots] = useState<"filled" | "empty">("filled")
  const changeTone = useCallback((value: string | null) => setTone((value ?? "ok") as CycleLine["tone"]), [])
  const changeSlots = useCallback((value: string | null) => setSlots(value === "empty" ? "empty" : "filled"), [])
  return (
    <div className="flex w-full max-w-[680px] flex-col gap-4">
      <DemoBar>
        <div className="flex flex-wrap gap-2">
          <SegmentedControl size="sm" value={tone} onValueChange={changeTone} aria-label="Last cycle">
            <SegmentedControlItem value="ok">Ok</SegmentedControlItem>
            <SegmentedControlItem value="running">Running</SegmentedControlItem>
            <SegmentedControlItem value="missed">Missed</SegmentedControlItem>
            <SegmentedControlItem value="none">None</SegmentedControlItem>
          </SegmentedControl>
          <SegmentedControl size="sm" value={slots} onValueChange={changeSlots} aria-label="Slots">
            <SegmentedControlItem value="filled">Slots filled</SegmentedControlItem>
            <SegmentedControlItem value="empty">Empty slots</SegmentedControlItem>
          </SegmentedControl>
        </div>
      </DemoBar>
      {slots === "filled" ?
        <SessionHeader lastCycle={LINES[tone]} ring={RING} spend={SPEND} action={ACTION} /> :
        <SessionHeader lastCycle={LINES[tone]} />}
    </div>
  )
}

function BriefStates() {
  const [written, setWritten] = useState<"facts" | "written">("facts")
  const changeWritten = useCallback(
    (value: string | null) => setWritten(value === "written" ? "written" : "facts"),
    []
  )
  return (
    <div className="flex w-full max-w-[680px] flex-col gap-4">
      <DemoBar>
        <SegmentedControl size="sm" value={written} onValueChange={changeWritten} aria-label="Brief">
          <SegmentedControlItem value="facts">Facts only</SegmentedControlItem>
          <SegmentedControlItem value="written">With written brief</SegmentedControlItem>
        </SegmentedControl>
      </DemoBar>
      <BriefCard facts={written === "written" ? WRITTEN : BRIEF_FACTS} accounts={REFS} />
    </div>
  )
}

export default function HomeSessionPage() {
  return (
    <>
      <Section title="Session header" lead="How the last cycle went, as an icon and words, never colour alone.">
        <Preview stage="beige" height="sm">
          <HeaderStates />
        </Preview>
        <Note>
          The ring and spend shown here stand in for the day's progress ring and the models' spend meter. A slot left
          out takes no room; with no cycle line and no slots, nothing is drawn.
        </Note>
      </Section>

      <Section
        title="Brief card"
        lead="The latest cycle, followed by a report for each account."
      >
        <Preview stage="beige" height="lg">
          <BriefStates />
        </Preview>
        <Note>
          Each account’s written brief appears above its sections.
        </Note>
      </Section>
    </>
  )
}
