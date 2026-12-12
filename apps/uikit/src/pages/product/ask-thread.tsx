import { useCallback, useEffect, useMemo, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { toast } from "@envoyos/ui/toast"
import type { Angle } from "../../examples/domain/ask/Angles.ts"
import type { MemoryEntry } from "../../examples/domain/memory/Memory.ts"
import { AngleCard } from "../../examples/tide/ask/angle-card.tsx"
import { AskComposer } from "../../examples/tide/ask/ask-composer.tsx"
import { AskThread, type AskTurnView } from "../../examples/tide/ask/ask-thread.tsx"
import { ProposalRow } from "../../examples/tide/memory/proposal-row.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import {
  ANGLES,
  ANSWERED,
  FAILED,
  INTERRUPTED,
  OVER_BUDGET,
  STREAMED_WORDS,
  TOOLS_BLOCK,
  WITH_PROPOSAL
} from "../../docs/samples/ask.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Ask thread",
  group: "Ask",
  order: 1,
  lead: "A conversation with Ask tide: your messages, then Tide's turns as they arrive, and the composer under them.",
  uses: []
}

const STATE_OPTIONS = [
  ["streaming", "Streaming"],
  ["angles", "With angles"],
  ["proposal", "Save this?"],
  ["interrupted", "Interrupted"],
  ["failed", "Failed"],
  ["budget", "Over budget"]
] as const
type State = (typeof STATE_OPTIONS)[number][0]

const FIXED: Readonly<Record<Exclude<State, "streaming">, ReadonlyArray<AskTurnView>>> = {
  angles: ANSWERED,
  proposal: WITH_PROPOSAL,
  interrupted: INTERRUPTED,
  failed: FAILED,
  budget: OVER_BUDGET
}
const FOLLOW_UPS = ["Shorter", "Spicier", "As a thread", "From another account"]

const done = (title: string) => () => toast.success({ title })
const SENT = done("Sent")
const SENT_AGAIN = done("Sent again")
const STOPPED = done("Stopped")
const renderAngle = (angle: Angle) => (
  <AngleCard
    angle={angle}
    account={PERSONAL_REF}
    onUse={done("Kept, and X opens with it")}
    onKeep={done("Kept")}
    onEdit={done("The editor opens here")}
  />
)
const renderProposal = (entry: MemoryEntry) => (
  <ProposalRow
    entry={entry}
    onAccept={done("Saved to memory")}
    onEdit={done("Saved with your words")}
    onReject={done("Not saved")}
    className="rounded-[14px] bg-bg px-4 shadow-card dark:bg-bg-2"
  />
)

function Conversation({ turns, running, followUps }: {
  readonly turns: ReadonlyArray<AskTurnView>
  readonly running: boolean
  readonly followUps: boolean
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-bg-2 p-4 shadow-hairline dark:bg-bg">
      <AskThread turns={turns} renderAngle={renderAngle} renderProposal={renderProposal} onRetry={SENT_AGAIN} />
      <AskComposer
        running={running}
        onSend={SENT}
        onStop={STOPPED}
        onFollowUp={SENT}
        {...(followUps ? { followUps: FOLLOW_UPS } : {})}
      />
    </div>
  )
}

/** A turn that streams its words in, one every 90ms, under its tools and angles. */
function Streaming() {
  const [words, setWords] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setWords((count) => Math.min(count + 1, STREAMED_WORDS.length)), 90)
    return () => clearInterval(timer)
  }, [])
  const running = words < STREAMED_WORDS.length
  const turns = useMemo((): ReadonlyArray<AskTurnView> => [ANSWERED[0]!, {
    _tag: "Tide",
    id: "tide",
    blocks: [
      TOOLS_BLOCK,
      { _tag: "Angles", id: "angles", angles: [ANGLES.reply, ANGLES.quote] },
      ...(words === 0 ? [] : [{ _tag: "Text", id: "tide:2", text: STREAMED_WORDS.slice(0, words).join("") } as const])
    ],
    status: running ? "streaming" : "done",
    error: null
  }], [running, words])
  return <Conversation turns={turns} running={running} followUps={false} />
}

function States() {
  const [state, setState] = useState<State>("streaming")
  const [replay, setReplay] = useState(0)
  const again = useCallback(() => setReplay((count) => count + 1), [])
  return (
    <div className="flex w-full max-w-[540px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="State" options={STATE_OPTIONS} value={state} onChange={setState} />
      </DemoBar>
      {state === "streaming" ?
        (
          <>
            <Button variant="ghost" size="xs" onClick={again} className="self-start">Stream it again</Button>
            <Streaming key={replay} />
          </>
        ) :
        <Conversation turns={FIXED[state]} running={false} followUps={state === "angles"} />}
    </div>
  )
}

export default function AskThreadPage() {
  return (
    <Section
      title="Turns and their endings"
      lead="Pick a state. Streaming replays an answer word by word under its cards: nothing above it moves."
    >
      <Preview stage="beige" height="xl">
        <States />
      </Preview>
      <Note>
        Tools show as quiet lines in words, angles as cards, and a memory Ask proposes under "Save this?". A turn cut
        off keeps what streamed; a failed one says why with Try again; over budget, Ask answers in words without calling
        a model. The composer takes up to 4,000 characters, ⌘↩ sends, and Send turns to Stop while a turn streams.
      </Note>
    </Section>
  )
}
