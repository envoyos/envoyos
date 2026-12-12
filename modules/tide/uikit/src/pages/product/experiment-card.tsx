import { useState } from "react"

import { type ExperimentArmView, ExperimentCard } from "@envoyos/tide-ui/tide/growth/experiment-card"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Experiment card",
  group: "Results",
  order: 3,
  lead:
    "One experiment the agent runs on an account: the question, each arm's posts against what it needs, medians, how each arm compares with the first, and the verdict once done.",
  uses: ["@ui-sdk/react/meter"]
}

type Phase = "running" | "due" | "done" | "abandoned"

const arms = (claim: number, question: number, done: boolean): ReadonlyArray<ExperimentArmView> => [
  {
    name: "Claim",
    value: "a bold claim",
    posts: claim,
    target: 6,
    open: done ? 0 : 1,
    median: "1.0× your median",
    interval: null
  },
  {
    name: "Question",
    value: "a question",
    posts: question,
    target: 6,
    open: done ? 0 : 2,
    median: "1.6× your median",
    interval: question < 3 ?
      "Too few posts to compare Question with Claim yet" :
      "Question beats Claim by 0.2× to 1.1× your median"
  }
]

const STATES: Readonly<
  Record<Phase, { readonly when: string; readonly arms: ReadonlyArray<ExperimentArmView>; readonly verdict?: string }>
> = {
  running: { when: "12 days left", arms: arms(4, 2, false) },
  due: { when: "3 days left", arms: arms(6, 6, false) },
  done: {
    when: "Finished 3 Dec",
    arms: arms(6, 6, true),
    verdict: "Example: questions reached about 1.6× claims over 6 posts each, clearly ahead. Open with a question."
  },
  abandoned: { when: "Stopped 28 Nov", arms: arms(2, 1, true) }
}

const OPTIONS = [["running", "Running"], ["due", "Due"], ["done", "Done"], ["abandoned", "Abandoned"]] as const
const abandon = () => toast.success({ title: "Example: asks first, then abandons" })
const LESSON = <a href="#experiment-card">See the lesson in memory</a>

function States() {
  const [phase, setPhase] = useState<Phase>("running")
  const state = STATES[phase]
  const live = phase === "running" || phase === "due"
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example experiment" options={OPTIONS} value={phase} onChange={setPhase} />
      </DemoBar>
      <ExperimentCard
        question="Example: do posts that open with a question reach further than a claim?"
        variable="How it opens"
        phase={phase}
        when={state.when}
        arms={state.arms}
        verdict={state.verdict ?? null}
        {...(phase === "done" ? { lesson: LESSON } : {})}
        {...(live ? { onAbandon: abandon } : {})}
      />
    </div>
  )
}

export default function ExperimentCardPage() {
  return (
    <Section
      title="States"
      lead="Running, ready to judge (every arm has its posts), finished with its verdict and lesson, and abandoned."
    >
      <Preview stage="beige" height="lg">
        <States />
      </Preview>
      <Note>
        The first arm is the baseline: each other arm says how it compares with it, from a 90% interval on the
        difference in median impressions. Across zero it says there's no clear difference yet; too few posts, too few to
        compare. Meters show only while it runs. Abandon asks first in the app. Growth, Experiments lists running ones
        first.
      </Note>
    </Section>
  )
}
