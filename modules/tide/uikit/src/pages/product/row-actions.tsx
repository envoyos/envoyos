import { useState } from "react"

import { type RowActionHandlers, RowActions } from "@envoyos/tide-ui/tide/suggestions/row-actions"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Row actions",
  group: "Suggestions",
  order: 2,
  lead: "A suggestion's ⋯ menu, where X keeps a post's caret: what the status allows, and nothing else.",
  uses: ["@ui-sdk/react/menu"]
}

const said = (title: string) => () => toast({ title, description: "Example: nothing changes." })
const HANDLERS: RowActionHandlers = {
  onKeep: said("Kept for later"),
  onSchedule: said("Schedule dialog opens"),
  onUnschedule: said("Back in the tray"),
  onPosted: said("Marked as posted"),
  onEdit: said("Editor opens in the row"),
  onNote: said("Note dialog opens"),
  onSkip: said("Skip dialog opens")
}
const WITH_EXTENSION: RowActionHandlers = { ...HANDLERS, onUseInX: said("X's composer opens with the text") }
const WITHDRAWN = { why: "your agent took it back" }

const STATUS_OPTIONS = [
  ["proposed", "Proposed"],
  ["kept", "Kept"],
  ["scheduled", "Scheduled"],
  ["posted", "Posted"],
  ["withdrawn", "Withdrawn"]
] as const
const KEYS_OPTIONS = [["off", "No shortcuts"], ["on", "Shortcuts"]] as const
const EXTENSION_OPTIONS = [["off", "No extension"], ["on", "With the extension"]] as const

function Menu() {
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number][0]>("proposed")
  const [keys, setKeys] = useState<"on" | "off">("off")
  const [extension, setExtension] = useState<"on" | "off">("off")
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
      </DemoBar>
      <div className="flex flex-wrap gap-2">
        <ChoiceBar label="Shortcuts" options={KEYS_OPTIONS} value={keys} onChange={setKeys} />
        <ChoiceBar label="Extension" options={EXTENSION_OPTIONS} value={extension} onChange={setExtension} />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl p-4 shadow-hairline">
        <p className="min-w-0 text-[15px] leading-5 text-fg-muted">Open the menu to see what this status offers.</p>
        <RowActions
          text="Typed errors aren't about catching more bugs."
          href="https://x.com/compose/post"
          status={status === "withdrawn" ? "proposed" : status}
          withdrawn={status === "withdrawn" ? WITHDRAWN : undefined}
          shortcuts={keys === "on"}
          {...(extension === "on" ? WITH_EXTENSION : HANDLERS)}
        />
      </div>
    </div>
  )
}

export default function RowActionsPage() {
  return (
    <Section
      title="Menu per status"
      lead="Proposed offers everything; kept has no Keep; scheduled swaps Schedule for Unschedule; a closed one offers Open and Copy."
    >
      <Preview height="lg">
        <Menu />
      </Preview>
      <Note>
        Use in X shows only with the extension. A withdrawn suggestion says why at the top and offers Open and Copy.
        With shortcuts on, O, P, L, D, E, N and S sit beside the items, for a list that binds them: hidden targets carry
        data-action so the list's keys reach them. A move a row doesn't hand over is hidden, never disabled.
      </Note>
    </Section>
  )
}
