import { useCallback, useState } from "react"

import { toast } from "@envoyos/ui/toast"
import type { Angle } from "../../examples/domain/ask/Angles.ts"
import { AngleCard } from "../../examples/tide/ask/angle-card.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { ANGLES, EDITS } from "../../docs/samples/ask.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Angle card",
  group: "Suggestions",
  order: 10,
  lead: "One way to answer a post, as Ask shows it: the draft as it will look on X, why it works, and Use, Keep, Edit.",
  uses: []
}

const KIND_OPTIONS = [["reply", "Reply"], ["quote", "Quote"], ["post", "Post"], ["thread", "Thread"]] as const
const STATE_OPTIONS = [["fresh", "New"], ["kept", "Kept"], ["edited", "With your edit"]] as const

const used = (angle: Angle) => toast.success({ title: "Kept, and X opens with it", description: angle.why })
const edit = () => toast.success({ title: "The editor opens here" })

function Kinds() {
  const [kind, setKind] = useState<Angle["kind"]>("reply")
  const [state, setState] = useState<"fresh" | "kept" | "edited">("fresh")
  const keep = useCallback(() => setState("kept"), [])
  return (
    <div className="flex w-full max-w-[520px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Kind" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      </DemoBar>
      <ChoiceBar label="State" options={STATE_OPTIONS} value={state} onChange={setState} />
      <AngleCard
        key={`${kind}-${state}`}
        angle={ANGLES[kind]}
        account={PERSONAL_REF}
        onUse={used}
        onKeep={keep}
        onEdit={edit}
        kept={state !== "fresh"}
        edited={state === "edited" ? EDITS[kind] : null}
      />
    </div>
  )
}

export default function AngleCardPage() {
  return (
    <Section title="Each kind" lead="Pick a kind and a state. Keep turns the card to Kept in place.">
      <Preview stage="beige" height="xl">
        <Kinds />
      </Preview>
      <Note>
        A reply reads as the post it will be, by the account that posts it. Use keeps the angle and opens X with its
        text in a new tab; Keep keeps it for Home; Edit opens the suggestion editor and keeps your version, shown first
        with a switch to the original. Nothing here posts.
      </Note>
    </Section>
  )
}
