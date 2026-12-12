import { useCallback, useMemo, useState } from "react"

import { toast } from "@envoyos/ui/toast"
import type { DraftNote } from "../../examples/domain/api/AskApi.ts"
import { AngleCard } from "../../examples/tide/ask/angle-card.tsx"
import { CheckNotes } from "../../examples/tide/overlay/check-notes.tsx"
import { PersonBadges } from "../../examples/tide/overlay/person-badges.tsx"
import { PostDot } from "../../examples/tide/overlay/post-dot.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, REFS } from "../../docs/samples/accounts.ts"
import { ANGLES } from "../../docs/samples/ask.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "tide in X",
  group: "Ask",
  order: 40,
  lead:
    "What the extension draws inside X: the dot on a post, Check's notes under the composer, a person's badges and the panel's angle card.",
  uses: []
}

const NOW = new Date("2026-12-12T10:00:00Z")

const EXAMPLE_NOTES: ReadonlyArray<DraftNote> = [
  {
    issue: "An em dash",
    line: "Shipping beats polishing — every time.",
    suggestion: "Your notes say no em dashes. Use a comma or a full stop."
  },
  { issue: "Opens with a hedge", line: "I think maybe", suggestion: "Start with the claim." },
  { issue: "Two links", line: null, suggestion: "X shows fewer replies with links. Keep one, or none." },
  { issue: "Over the limit", line: null, suggestion: "It's 312 characters. Cut the second sentence." }
]

const COUNT_OPTIONS = [["one", "One note"], ["four", "Four notes"]] as const
const WAITING_OPTIONS = [["fresh", "5 hours"], ["days", "2 days"], ["none", "Not waiting"]] as const
const WAITING_SINCE = {
  fresh: new Date("2026-12-12T05:00:00Z"),
  days: new Date("2026-12-10T08:00:00Z"),
  none: null
} as const

const opened = () => toast.success({ title: "Ask opens beside the timeline" })
const used = () => toast.success({ title: "X's composer fills with it, and you press Post" })

function Dots() {
  return (
    <div className="flex flex-col gap-3">
      {REFS.map((account) => (
        <div key={account.id} className="flex items-center gap-3 text-[13px] text-fg-muted">
          <PostDot
            colour={account.colour}
            handle={account.handle}
            state="open"
            angle={ANGLES.reply.text}
            onOpen={opened}
          />
          <PostDot colour={account.colour} handle={account.handle} state="posted" angle={null} onOpen={opened} />
          @{account.handle}
        </div>
      ))}
    </div>
  )
}

function Notes() {
  const [count, setCount] = useState<"one" | "four">("four")
  const [dismissed, setDismissed] = useState<ReadonlyArray<string>>([])
  const shown = useMemo(
    () => EXAMPLE_NOTES.slice(0, count === "one" ? 1 : 4).filter((note) => !dismissed.includes(note.issue)),
    [count, dismissed]
  )
  const choose = useCallback((next: "one" | "four") => {
    setCount(next)
    setDismissed([])
  }, [])
  const dismiss = useCallback((index: number) => {
    const note = shown[index]
    if (note !== undefined) setDismissed((now) => [...now, note.issue])
  }, [shown])
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <ChoiceBar label="Notes" options={COUNT_OPTIONS} value={count} onChange={choose} />
      <CheckNotes notes={shown} onDismiss={dismiss} />
    </div>
  )
}

function Badges() {
  const [waiting, setWaiting] = useState<keyof typeof WAITING_SINCE>("days")
  return (
    <div className="flex flex-col items-start gap-4">
      <ChoiceBar label="Waiting" options={WAITING_OPTIONS} value={waiting} onChange={setWaiting} />
      <PersonBadges circle="Builders" reply="never" waitingSince={WAITING_SINCE[waiting]} now={NOW} />
      <PersonBadges circle={null} reply="careful" waitingSince={WAITING_SINCE[waiting]} now={NOW} />
    </div>
  )
}

export default function OverlayPage() {
  return (
    <>
      <Section title="The dot" lead="Example accounts. A filled dot: tide suggests answering. A ring: posted.">
        <Preview stage="beige">
          <Dots />
        </Preview>
        <Note>
          Hover or focus a dot for the account and the angle; a click opens Ask on the post. It sits in X's action bar,
          so it stays 6 px inside a 32 px target.
        </Note>
      </Section>
      <Section title="Check's notes" lead="Example notes on an example draft. Each one dismisses on its own.">
        <Preview stage="beige" height="lg">
          <Notes />
        </Preview>
        <Note>At most four notes show. They appear only after the owner presses Check: nothing is read before.</Note>
      </Section>
      <Section title="Badges" lead="Example people, beside a name on a profile or in a hover card.">
        <Preview stage="beige">
          <Badges />
        </Preview>
      </Section>
      <Section title="Angle card, compact" lead="An example angle, at the panel's size beside X's timeline.">
        <Preview stage="beige" height="lg">
          <div className="w-[360px]">
            <AngleCard angle={ANGLES.reply} account={PERSONAL_REF} onUse={used} onKeep={used} size="compact" />
          </div>
        </Preview>
        <Note>In X there is no Edit: Use fills X's composer, where the owner edits it before pressing Post.</Note>
      </Section>
    </>
  )
}
