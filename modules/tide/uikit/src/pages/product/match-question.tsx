import { useState } from "react"

import { MatchQuestion } from "@envoyos/tide-ui/tide/suggestions/match-question"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { MATCH_CANDIDATES, POST_UNSURE } from "../../docs/samples/suggestion-states.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Match question",
  group: "Suggestions",
  order: 8,
  lead: "\"Is this the post?\" for a suggestion tide matched to a post without being sure. The owner decides.",
  uses: []
}

const CANDIDATE_OPTIONS = [["one", "One candidate"], ["two", "Two candidates"]] as const
const ONE = MATCH_CANDIDATES.slice(0, 1)

const confirmed = () => toast.success({ title: "Marked as posted", description: "Example: nothing changes." })
const rejected = () => toast({ title: "Not this one", description: "Example: it won't be offered again." })

function Question() {
  const [count, setCount] = useState<"one" | "two">("one")
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Candidates" options={CANDIDATE_OPTIONS} value={count} onChange={setCount} />
      </DemoBar>
      <MatchQuestion
        suggestion={POST_UNSURE}
        account={PERSONAL_REF}
        candidates={count === "one" ? ONE : MATCH_CANDIDATES}
        onConfirm={confirmed}
        onReject={rejected}
      />
    </div>
  )
}

export default function MatchQuestionPage() {
  return (
    <Section title="States" lead="One candidate asks Yes or No. Two ask which one, or Neither.">
      <Preview height="xl">
        <Question />
      </Preview>
      <Note>
        Each candidate says how alike it reads, "Close" or "Similar", never a score. A post turned down is never offered
        for that suggestion again.
      </Note>
    </Section>
  )
}
