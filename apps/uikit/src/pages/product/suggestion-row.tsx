import { useState } from "react"

import { toast } from "@envoyos/ui/toast"
import { Suggestion } from "../../examples/domain/suggestions/Suggestion.ts"
import type { PreviewImage } from "../../examples/tide/suggestions/draft-preview.tsx"
import type { RowActionHandlers } from "../../examples/tide/suggestions/row-actions.tsx"
import { SuggestionRow } from "../../examples/tide/suggestions/suggestion-row.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import {
  KINDS,
  POST_KEPT,
  POST_NOW,
  POST_SCHEDULED,
  POST_WEEK,
  POST_WITHDRAWN,
  targetOf,
  VISUAL_IMAGES
} from "../../docs/samples/suggestion-states.ts"
import { POST, POST_EDITED, REPLY, VISUAL } from "../../docs/samples/tide.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Suggestion row",
  group: "Suggestions",
  order: 1,
  lead:
    "One suggestion as X draws a post, whatever its kind: what it is and how soon, the draft, why the agent suggests it, and the user's note. Its moves sit in the ⋯ menu.",
  uses: ["motion"]
}

const said = (title: string) => () => toast({ title, description: "Example: nothing changes." })
const ACTIONS: RowActionHandlers = {
  onKeep: said("Kept for later"),
  onSchedule: said("Schedule dialog opens"),
  onUnschedule: said("Back in the tray"),
  onPosted: said("Marked as posted"),
  onEdit: said("Editor opens in the row"),
  onNote: said("Note dialog opens"),
  onSkip: said("Skip dialog opens"),
  onUseInX: said("X's composer opens with the text")
}

const KIND_OPTIONS = KINDS.map(([kind, label]) => [kind, label] as const)
const STATUS_OPTIONS = [
  ["proposed", "Proposed"],
  ["kept", "Kept"],
  ["scheduled", "Scheduled"],
  ["withdrawn", "Withdrawn"]
] as const
const VERSION_OPTIONS = [
  ["agent", "Agent's only"],
  ["yours", "With your version"],
  ["note", "Version and note"]
] as const

const STATUSES = {
  proposed: POST,
  kept: POST_KEPT,
  scheduled: POST_SCHEDULED,
  withdrawn: POST_WITHDRAWN
} as const

const YOURS_ONLY = new Suggestion({ ...POST_EDITED, lastNote: null })

const VERSIONS = {
  agent: POST,
  yours: YOURS_ONLY,
  note: POST_EDITED
} as const

const NO_IMAGES: ReadonlyArray<PreviewImage> = []

const FRAME = "w-full max-w-[600px] bg-bg shadow-[inset_0_1px_0_var(--color-hairline)]"

function Row({ suggestion, density = "full", shortcuts = false }: {
  readonly suggestion: Suggestion
  readonly density?: "full" | "compact"
  readonly shortcuts?: boolean
}) {
  const images = suggestion.kind === "visual" ? VISUAL_IMAGES : NO_IMAGES
  return (
    <SuggestionRow
      suggestion={suggestion}
      account={PERSONAL_REF}
      target={targetOf(suggestion)}
      images={images}
      actions={ACTIONS}
      density={density}
      shortcuts={shortcuts}
    />
  )
}

function Kinds() {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("reply")
  const entry = KINDS.find(([value]) => value === kind)?.[2] ?? REPLY
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Kind" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      </DemoBar>
      <div className={FRAME}>
        <Row suggestion={entry} />
      </div>
    </div>
  )
}

function Statuses() {
  const [status, setStatus] = useState<keyof typeof STATUSES>("proposed")
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
      </DemoBar>
      <div className={FRAME}>
        <Row suggestion={STATUSES[status]} />
      </div>
    </div>
  )
}

function Versions() {
  const [version, setVersion] = useState<keyof typeof VERSIONS>("yours")
  const entry = VERSIONS[version]
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Version" options={VERSION_OPTIONS} value={version} onChange={setVersion} />
      </DemoBar>
      <div className={FRAME}>
        <Row suggestion={entry} />
      </div>
    </div>
  )
}

function Priorities() {
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-3">
      <DemoBar />
      <div className={FRAME}>
        <Row suggestion={POST_NOW} />
        <Row suggestion={POST} />
        <Row suggestion={POST_WEEK} />
      </div>
    </div>
  )
}

function Compact() {
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <DemoBar />
      <div className={FRAME}>
        <Row suggestion={REPLY} density="compact" />
        <Row suggestion={VISUAL} density="compact" />
      </div>
    </div>
  )
}

export default function SuggestionRowPage() {
  return (
    <>
      <Section
        title="Every kind"
        lead="A reply and a mention reply sit under the post they answer; the rest are the post they will be."
      >
        <Preview height="xl">
          <Kinds />
        </Preview>
        <Note>
          The first line says the kind, the account, how soon (Now, Today; nothing for this week) and how long it stays
          worth posting. Then the draft as X draws it, why the agent suggests it, and the newest note.
        </Note>
      </Section>

      <Section
        title="Status"
        lead="Kept and scheduled rows look like proposed ones; a withdrawn one offers only Open and Copy."
      >
        <Preview height="lg">
          <Statuses />
        </Preview>
      </Section>

      <Section
        title="The owner's version and note"
        lead="Their version leads, marked Edited; the agent's is a tap away in the preview."
      >
        <Preview height="lg">
          <Versions />
        </Preview>
      </Section>

      <Section title="Priorities" lead="Now and Today are said in words; this week is the quiet default.">
        <Preview height="xl">
          <Priorities />
        </Preview>
      </Section>

      <Section title="Compact" lead="In sheets and Ask: no target post, and one line of why.">
        <Preview height="lg">
          <Compact />
        </Preview>
      </Section>
    </>
  )
}
