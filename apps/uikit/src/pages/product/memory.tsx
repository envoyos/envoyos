import { useCallback, useState } from "react"

import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { toast } from "@envoyos/ui/toast"
import type { MemoryEntry } from "../../examples/domain/memory/Memory.ts"
import { EvidenceChips } from "../../examples/tide/memory/evidence-chips.tsx"
import { HistoryItem } from "../../examples/tide/memory/history-item.tsx"
import { MemoryRow } from "../../examples/tide/memory/memory-row.tsx"
import { ProposalRow } from "../../examples/tide/memory/proposal-row.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import {
  CADENCE,
  CAREFUL_REPLY,
  CIRCLE,
  FROM_CHAT,
  GOAL,
  HISTORY,
  LESSON,
  NEVER_REPLY,
  PILLARS,
  PROPOSED,
  RETIRE_PROPOSED,
  RETIRED,
  UNTRUSTED,
  WEEKLY_CYCLES,
  YOU_FACT
} from "../../docs/samples/memory.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Memory",
  group: "Memory",
  order: 1,
  lead:
    "What tide knows about you, your accounts, people and posts: each entry in words, where it came from, and the owner's say over it.",
  uses: ["date-fns"]
}

const SCOPES = {
  you: { label: "You", rows: [{ entry: YOU_FACT, scope: "You" }] },
  account: {
    label: "Account",
    rows: [{ entry: LESSON, scope: "@envoy_builds" }, { entry: FROM_CHAT, scope: "@envoy_builds" }]
  },
  person: {
    label: "Person",
    rows: [{ entry: CIRCLE, scope: "@mira_builds" }, { entry: NEVER_REPLY, scope: "@loud_takes" }]
  },
  post: { label: "Post", rows: [{ entry: UNTRUSTED, scope: "Post" }] },
  retired: { label: "Retired", rows: [{ entry: RETIRED, scope: "@envoy_builds" }] }
} as const

const FIELDS: ReadonlyArray<{ readonly entry: MemoryEntry; readonly scope: string }> = [
  { entry: PILLARS, scope: "@envoy_builds" },
  { entry: GOAL, scope: "@envoy_builds" },
  { entry: CADENCE, scope: "@envoy_builds" },
  { entry: CIRCLE, scope: "@mira_builds" },
  { entry: NEVER_REPLY, scope: "@loud_takes" },
  { entry: CAREFUL_REPLY, scope: "@sam_ships" }
]

const edited = (text: string) => toast.success({ title: "Saved", description: text })
const retired = () => toast.success({ title: "Retired" })
const restored = () => toast.success({ title: "Restored" })
const accepted = () => toast.success({ title: "Accepted" })
const rejected = (why?: string) =>
  toast.success({ title: "Rejected", ...(why === undefined ? {} : { description: why }) })
const EVIDENCE = [...LESSON.evidence, ...FROM_CHAT.evidence, ...UNTRUSTED.evidence]
const hrefOf = (item: MemoryEntry["evidence"][number]) => item.type === "stat" ? null : "#memory"

function Rows({ rows }: { readonly rows: ReadonlyArray<{ readonly entry: MemoryEntry; readonly scope: string }> }) {
  return (
    <div className="flex flex-col rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2">
      {rows.map(({ entry, scope }) => (
        <MemoryRow
          key={entry.id}
          entry={entry}
          scopeLabel={scope}
          onEdit={edited}
          onRetire={retired}
          onRestore={restored}
          weeklyCycles={WEEKLY_CYCLES}
        />
      ))}
    </div>
  )
}

function ScopeStates() {
  const [scope, setScope] = useState<keyof typeof SCOPES>("account")
  const change = useCallback((value: string | null) => setScope((value ?? "account") as keyof typeof SCOPES), [])
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar>
        <SegmentedControl size="sm" value={scope} onValueChange={change} aria-label="Scope">
          {Object.entries(SCOPES).map(([value, { label }]) => (
            <SegmentedControlItem key={value} value={value}>{label}</SegmentedControlItem>
          ))}
        </SegmentedControl>
      </DemoBar>
      <Rows rows={SCOPES[scope].rows} />
    </div>
  )
}

function Editing() {
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar />
      <div className="flex flex-col rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2">
        <MemoryRow entry={YOU_FACT} scopeLabel="You" onEdit={edited} onRetire={retired} editing />
      </div>
    </div>
  )
}

function Proposals() {
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar />
      <div className="flex flex-col rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2">
        <ProposalRow
          entry={PROPOSED}
          scopeLabel="@envoy_builds"
          onAccept={accepted}
          onEdit={edited}
          onReject={rejected}
          weeklyCycles={WEEKLY_CYCLES}
        />
        <ProposalRow
          entry={RETIRE_PROPOSED}
          scopeLabel="@envoy_builds"
          onAccept={retired}
          onEdit={edited}
          onReject={rejected}
        />
      </div>
    </div>
  )
}

export default function MemoryPage() {
  return (
    <>
      <Section title="Memory row" lead="One entry per row, per scope: you, an account, a person, a post.">
        <Preview stage="beige" height="lg">
          <ScopeStates />
        </Preview>
        <Note>
          The kind is the quiet label, the source is in words ("From 3 skips", "From Ask, 11 Dec", "You"). An entry
          added from chat carries Undo; one learned from text on X is marked, because that text is data, never
          instructions.
        </Note>
      </Section>

      <Section title="Typed fields" lead="Fields with data draw it: pillars as chips, the goal and cadence in words.">
        <Preview stage="beige" height="xl">
          <div className="flex w-full max-w-[640px] flex-col gap-3">
            <DemoBar />
            <Rows rows={FIELDS} />
          </div>
        </Preview>
      </Section>

      <Section title="Editing" lead="Edit changes the text in place. ⌘↩ saves, Esc cancels, empty text can't be saved.">
        <Preview stage="beige" height="md">
          <Editing />
        </Preview>
      </Section>

      <Section title="Proposal row" lead="An entry waiting for you: accept it, edit then accept, or reject with why.">
        <Preview stage="beige" height="lg">
          <Proposals />
        </Preview>
      </Section>

      <Section
        title="Evidence chips"
        lead="What an entry was learned from. Each chip opens its record when it has one."
      >
        <Preview stage="beige" height="sm">
          <div className="flex w-full max-w-[640px] flex-col gap-3">
            <DemoBar />
            <EvidenceChips evidence={EVIDENCE} hrefOf={hrefOf} />
          </div>
        </Preview>
      </Section>

      <Section title="History item" lead="Every change to an entry, who made it and when.">
        <Preview stage="beige" height="lg">
          <div className="flex w-full max-w-[640px] flex-col gap-3">
            <DemoBar />
            <div className="flex flex-col rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2">
              {HISTORY.map(({ event, text }) => <HistoryItem key={event.id} event={event} entryText={text} />)}
            </div>
          </div>
        </Preview>
      </Section>
    </>
  )
}
