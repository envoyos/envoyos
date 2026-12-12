import { useState } from "react"

import { ClosedRow } from "@envoyos/tide-ui/tide/suggestions/closed-row"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { EXPIRED, POSTED, SKIPPED } from "../../docs/samples/suggestion-states.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Closed row",
  group: "Suggestions",
  order: 9,
  lead: "One closed suggestion on a line, for Recently closed: its kind, the account, how and when it closed.",
  uses: []
}

const UNDO_OPTIONS = [["with", "With Undo"], ["without", "Without Undo"]] as const
const undone = () => toast({ title: "Back in the tray", description: "Example: nothing changes." })

function Rows() {
  const [undo, setUndo] = useState<"with" | "without">("with")
  const onUndo = undo === "with" ? undone : undefined
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Undo" options={UNDO_OPTIONS} value={undo} onChange={setUndo} />
      </DemoBar>
      <ul className="flex flex-col divide-y divide-hairline rounded-2xl px-4 shadow-hairline">
        <ClosedRow suggestion={POSTED} account={PERSONAL_REF} status="Posted" time="9:41 AM" onUndo={onUndo} />
        <ClosedRow
          suggestion={SKIPPED}
          account={PERSONAL_REF}
          status="Skipped: too salesy, not my voice"
          time="Yesterday"
          onUndo={onUndo}
        />
        <ClosedRow suggestion={EXPIRED} account={PERSONAL_REF} status="Expired" time="Mon" onUndo={onUndo} />
      </ul>
    </div>
  )
}

export default function ClosedRowPage() {
  return (
    <Section title="States" lead="Posted, skipped with its reasons, and expired.">
      <Preview height="md">
        <Rows />
      </Preview>
      <Note>
        Undo shows only where it is allowed: a skip within the week, or a post the owner marked by hand. On a phone the
        status moves under the first line of the draft.
      </Note>
    </Section>
  )
}
