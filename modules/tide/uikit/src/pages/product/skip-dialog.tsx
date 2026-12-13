import { type MouseEvent, useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { SkipDialog, type SkipFeedback } from "@envoyos/tide-ui/tide/suggestions/skip-dialog"
import { toast } from "@envoyos/tide-ui/toast"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Skip popover",
  group: "Suggestions",
  order: 5,
  lead:
    "Skip, with why: the reasons as chips to pick any of, and the user's own words for the agent. Nothing picked is a quick skip.",
  uses: ["@ui-sdk/react/popover"]
}

const skipped = ({ reasons, note }: SkipFeedback) =>
  toast.success({
    title: reasons.length === 0 && note === undefined ? "Skipped" : "Skipped, and your agent will read why",
    ...(note === undefined ? {} : { description: note })
  })

function Demos() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState<"post" | "reply" | null>(null)
  const close = useCallback((next: boolean) => {
    if (!next) setOpen(null)
  }, [])
  const post = useCallback((event: MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget)
    setOpen("post")
  }, [])
  const reply = useCallback((event: MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget)
    setOpen("reply")
  }, [])
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar />
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={post}>Skip a post</Button>
        <Button variant="secondary" onClick={reply}>Skip a reply</Button>
      </div>
      <SkipDialog anchor={anchor} open={open === "post"} onOpenChange={close} onSkip={skipped} title="Skip this post" />
      <SkipDialog
        anchor={anchor}
        open={open === "reply"}
        onOpenChange={close}
        onSkip={skipped}
        title="Skip this reply"
      />
    </div>
  )
}

export default function SkipDialogPage() {
  return (
    <Section
      title="States"
      lead="Open it, pick none, one or several of the ten reasons, and say why in your own words, or not."
    >
      <Preview height="md">
        <Demos />
      </Preview>
      <Note>
        The line beside Skip says what will go to the agent: a quick skip, the reasons picked, or the user's words. ⌘↩
        in the field skips. Opened from a row's ⋯ menu or with S in Suggestions. The agent reads the reasons and words
        over MCP (tide_suggestions_feedback) before it proposes again.
      </Note>
    </Section>
  )
}
