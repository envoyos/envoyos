import { useCallback, useMemo, useState } from "react"

import { Countdown } from "../../examples/tide/suggestions/countdown.tsx"
import { SuggestionRow } from "../../examples/tide/suggestions/suggestion-row.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { REPLY } from "../../docs/samples/tide.ts"
import { TEXT_POST } from "../../docs/samples/x.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Countdown",
  group: "Suggestions",
  order: 11,
  lead:
    "How long a reply window has: to two hours after the post, quiet in its last 15 minutes, then to when the reply expires.",
  uses: ["usehooks-ts"]
}

const MINUTE = 60_000

// Minutes left until the window closes, for each example; the reply expires 22 hours after it closes.
const STATES = { fresh: 100, closing: 12, closed: -40 } as const
const OPTIONS = [["fresh", "Fresh"], ["closing", "Closing"], ["closed", "Closed"]] as const
const NO_ACTIONS = {}

// An example's times, made when it is picked, so it counts from then.
const picked = (state: keyof typeof STATES) => {
  const closesAt = new Date(Date.now() + STATES[state] * MINUTE)
  return { state, times: { closesAt, expiresAt: new Date(closesAt.getTime() + 22 * 60 * MINUTE) } }
}

function States() {
  const [{ state, times }, setPicked] = useState(() => picked("fresh"))
  const setState = useCallback((next: keyof typeof STATES) => setPicked(picked(next)), [])
  const timer = useMemo(
    () => <Countdown key={state} closesAt={times.closesAt} expiresAt={times.expiresAt} className="ms-auto" />,
    [state, times]
  )
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example window" options={OPTIONS} value={state} onChange={setState} />
      </DemoBar>
      <div className="rounded-[14px] bg-bg p-4 shadow-card dark:bg-bg-2">
        <Countdown key={state} closesAt={times.closesAt} expiresAt={times.expiresAt} />
      </div>
      <div className="overflow-hidden rounded-[14px] bg-bg shadow-card dark:bg-bg-2">
        <SuggestionRow
          suggestion={REPLY}
          account={PERSONAL_REF}
          target={TEXT_POST}
          actions={NO_ACTIONS}
          timer={timer}
        />
      </div>
    </div>
  )
}

export default function CountdownPage() {
  return (
    <Section
      title="States"
      lead="Fresh, closing (the last 15 minutes) and closed (counting to the expiry), alone and in an example reply row."
    >
      <Preview stage="beige" height="md">
        <States />
      </Preview>
      <Note>
        Home's reply windows show it in place of the row's expiry. It ticks every second in its last hour and every half
        minute before, and holds its width, so nothing in the row moves as the words change. Fresh is the only state in
        full ink; closing and closed are quiet, never alarming.
      </Note>
    </Section>
  )
}
