import { type MouseEvent, useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { NoteDialog } from "@envoyos/tide-ui/tide/suggestions/note-dialog"
import { toast } from "@envoyos/tide-ui/toast"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { POST_EDITED } from "../../docs/samples/tide.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Note popover",
  group: "Suggestions",
  order: 6,
  lead:
    "A note for the agent on one suggestion. Notes are added to its log, never replaced: the newest shows on the row.",
  uses: ["@ui-sdk/react/popover", "@ui-sdk/react/textarea"]
}

const saved = (text: string) => toast.success({ title: "Note added", description: text })

function Demos() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState<"empty" | "previous" | null>(null)
  const close = useCallback((next: boolean) => {
    if (!next) setOpen(null)
  }, [])
  const empty = useCallback((event: MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget)
    setOpen("empty")
  }, [])
  const previous = useCallback((event: MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget)
    setOpen("previous")
  }, [])
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar />
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={empty}>No note yet</Button>
        <Button variant="secondary" onClick={previous}>With a previous note</Button>
      </div>
      <NoteDialog anchor={anchor} open={open === "empty"} onOpenChange={close} previous={null} onSave={saved} />
      <NoteDialog
        anchor={anchor}
        open={open === "previous"}
        onOpenChange={close}
        previous={POST_EDITED.lastNote}
        onSave={saved}
      />
    </div>
  )
}

export default function NoteDialogPage() {
  return (
    <Section title="States" lead="Empty, and with the last note shown above the field for context.">
      <Preview height="md">
        <Demos />
      </Preview>
      <Note>
        The field takes focus as it opens, ⌘↩ saves, and an empty note can't be saved. Opened from a row's ⋯ menu or
        with N in Suggestions. The agent reads every note over MCP before it suggests more.
      </Note>
    </Section>
  )
}
