/**
 * The owner reviews a structured suggestion before it replaces the editor contents.
 * @stability unstable
 * @since 0.0.1
 */
import type { designResult } from "@envoyos/protocol/WidgetDesign"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import type { Layout } from "@envoyos/sdk/Widgets"
import { Button } from "@envoyos/ui/button"
import { Textarea } from "@envoyos/ui/textarea"
import { useState } from "react"

import { design } from "../atoms/design.ts"

type Draft = typeof designResult.Type

function example(prompt: string): Draft {
  const blocks: Array<Draft["blocks"][number]> = [{ kind: "date", label: "Today", value: 0 }]

  if (/time|clock/i.test(prompt)) blocks.push({ kind: "time", label: "Local time", value: 0 })
  if (/inbox|message|mail/i.test(prompt)) blocks.push({ kind: "inbox", label: "Unread", value: 0 })
  if (/approval/i.test(prompt)) blocks.push({ kind: "approvals", label: "Approvals", value: 0 })
  if (/run/i.test(prompt)) blocks.push({ kind: "runs", label: "Recent runs", value: 0 })
  if (/goal|progress/i.test(prompt)) blocks.push({ kind: "ring", label: "Progress", value: 50 })
  if (blocks.length === 1 || /task|check/i.test(prompt)) {
    blocks.push({ kind: "checkbox", label: "Plan the day", value: 0 })
  }

  return { title: "Daily briefing", blocks }
}

/** @internal */
export function Assistant({ preview, apply }: { preview: boolean; apply: (name: string, blocks: Layout) => void }) {
  const scope = useHomeScope()
  const result = useAtomValue(design)
  const submit = useAtomSet(design)
  const [question, edit] = useState("")
  const [sample, set] = useState<Draft>()
  const [asked, mark] = useState("")
  const draft = asked === question && asked
    ? (preview ? sample : result._tag === "Success" ? result.value : undefined)
    : undefined

  if (!preview && scope === "local") {
    return <p>Sign in to generate a widget. You can still design one with blocks or JSON.</p>
  }

  function request() {
    mark(question)
    if (preview) set(example(question))
    else submit({ payload: { question: question.trim(), key: crypto.randomUUID() } })
  }

  return (
    <div className="grid gap-3">
      <Textarea
        rows={4}
        aria-label="Describe a widget"
        maxLength={600}
        value={question}
        placeholder="Show today’s date, unread messages and a morning checklist"
        onChange={(e) => edit(e.target.value)}
      />
      <p className="text-xs text-fg-muted">
        {preview
          ? "Preview uses sample blocks on this device."
          : "Only your description goes to the configured AI provider."}
      </p>
      <Button variant="secondary" disabled={!question.trim() || result.waiting} onClick={request}>
        {result.waiting ? "Designing…" : "Generate draft"}
      </Button>
      {asked && result._tag === "Failure" && !preview && !result.waiting && (
        <p role="alert">Couldn’t generate a draft. Check the home-widget model in Console and try again.</p>
      )}
      {draft && !result.waiting && (
        <div className="grid gap-2 rounded-xl border border-hairline p-3">
          <h3 className="font-medium">{draft.title}</h3>
          {draft.blocks.map((part, i) => (
            <div key={i} className="flex justify-between gap-2">
              {part.label}
              <span className="text-fg-muted">{part.kind}</span>
            </div>
          ))}
          <Button
            onClick={() =>
              apply(
                draft.title,
                draft.blocks.map(({ kind, label, value }, index) => {
                  const id = "part" + index
                  if (
                    kind === "date" || kind === "time" || kind === "inbox" || kind === "approvals" || kind === "runs"
                  ) return { id, kind: "text", text: label + "  {" + kind + "}" }

                  return { id, kind, text: label, value }
                })
              )}
          >
            Use draft
          </Button>
        </div>
      )}
    </div>
  )
}
