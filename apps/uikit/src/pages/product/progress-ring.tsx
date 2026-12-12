import { useMemo, useState } from "react"

import type { Progress } from "../../examples/domain/cadence/Cadence.ts"
import { ProgressRing } from "../../examples/tide/growth/progress-ring.tsx"
import { SessionHeader } from "../../examples/tide/home/session-header.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Progress ring",
  group: "Home",
  order: 3,
  lead:
    "One account's day against its cadence in Home's header: posts on the outer ring, replies on the inner, the counts beside it.",
  uses: []
}

const day = (posts: number, replies: number): Progress => ({
  posts: { done: posts, target: 3 },
  replies: { done: replies, target: 15 },
  threads: { done: 0, target: 1 },
  long: { done: 0, target: 0 }
})

const STATES = {
  empty: day(0, 0),
  partway: day(2, 9),
  done: day(3, 15),
  over: day(5, 22),
  none: null
} as const

const OPTIONS = [
  ["empty", "Nothing yet"],
  ["partway", "Partway"],
  ["done", "Done"],
  ["over", "Over target"],
  ["none", "No cadence"]
] as const

const LINE = { tone: "ok", words: "Example: last cycle 2 hours ago, 12 suggestions" } as const

function States() {
  const [state, setState] = useState<keyof typeof STATES>("partway")
  const ring = useMemo(
    () => [
      <ProgressRing key="personal" account={PERSONAL_REF} progress={STATES[state]} />,
      <ProgressRing key="product" account={PRODUCT_REF} progress={day(1, 4)} />
    ],
    [state]
  )
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example day" options={OPTIONS} value={state} onChange={setState} />
      </DemoBar>
      <SessionHeader lastCycle={LINE} ring={ring} />
    </div>
  )
}

export default function ProgressRingPage() {
  return (
    <Section
      title="In the session header"
      lead="Switch the first example account's day; the second stays partway. On a phone the cycle line wraps under the rings."
    >
      <Preview stage="beige" height="sm">
        <States />
      </Preview>
      <Note>
        Each ring fills to its target and stays full past it; the counts say how far over. Without a cadence the rings
        stay empty and say so (Home leaves such an account out). The account's picture sits in the middle, so several
        accounts read apart. Screen readers hear the whole line: "@envoy_builds: 2 of 3 posts, 9 of 15 replies, 0 of 1
        thread this week".
      </Note>
    </Section>
  )
}
