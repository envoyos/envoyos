import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { Kbd, KbdGroup } from "@envoyos/tide-ui/kbd"
import { Textarea } from "@envoyos/tide-ui/textarea"
import { SendIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Textarea",
  group: "Forms",
  order: 3,
  lead: "A multi-line input that grows with its text.",
  uses: ["@ui-sdk/react/textarea", "torph"]
}

const BIO_LIMIT = 160

interface Comment {
  readonly id: number
  readonly name: string
  readonly username: string
  readonly text: string
  readonly when: string
}

const FIRST_COMMENTS: ReadonlyArray<Comment> = [
  {
    id: 1,
    name: "Lee Robinson",
    username: "leerob",
    text: "Can we ship the new pricing page behind a flag first?",
    when: "2h ago"
  },
  { id: 2, name: "Emil Kowalski", username: "emilkowalski", text: "Yes, the flag is ready in staging.", when: "1h ago" }
]

function Bio() {
  const [bio, setBio] = useState("Design engineer. Building calm interfaces and the tools behind them.")
  const change = useCallback((value: string) => setBio(value), [])
  const left = BIO_LIMIT - bio.length
  return (
    <Field className="max-w-96" invalid={left < 0}>
      <FieldLabel>
        Bio
        <TextMorph className="text-[13px] font-normal text-fg-subtle tabular-nums">
          {left < 0 ? `${-left} over` : `${left} left`}
        </TextMorph>
      </FieldLabel>
      <Textarea value={bio} onValueChange={change} placeholder="Tell people a little about yourself" />
      {left < 0 ?
        <FieldError>Keep it to {BIO_LIMIT} characters</FieldError> :
        <FieldDescription>Shown on your public profile.</FieldDescription>}
    </Field>
  )
}

function CommentThread() {
  const [comments, setComments] = useState<ReadonlyArray<Comment>>(FIRST_COMMENTS)
  const [draft, setDraft] = useState("")
  const change = useCallback((value: string) => setDraft(value), [])
  const post = useCallback(() => {
    const text = draft.trim()
    if (text === "") {
      return
    }
    setComments((current) => [
      ...current,
      { id: current.length + 1, name: "Guillermo Rauch", username: "rauchg", text, when: "Just now" }
    ])
    setDraft("")
  }, [draft])
  const empty = draft.trim() === ""
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <Avatar name={comment.name} src={avatar(comment.username)} size="sm" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-sm">
                <span className="font-semibold text-fg">{comment.name}</span>{" "}
                <span className="text-fg-subtle">{comment.when}</span>
              </p>
              <p className="text-[15px] leading-[22px] text-pretty whitespace-pre-line text-fg">{comment.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <Textarea
        value={draft}
        onValueChange={change}
        onSubmit={post}
        submitShortcut="mod+enter"
        placeholder="Write a comment"
        aria-label="Comment"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[13px] text-fg-subtle">
          <KbdGroup>
            <Kbd size="sm">⌘</Kbd>
            <Kbd size="sm">Enter</Kbd>
          </KbdGroup>
          to post
        </span>
        <Button disabled={empty} onClick={post}>
          <SendIcon aria-hidden="true" />
          Comment
        </Button>
      </div>
    </div>
  )
}

const PROPS = [
  {
    name: "autoResize",
    type: "boolean",
    default: "true",
    description: "Grow and shrink with the text."
  },
  {
    name: "submitShortcut",
    type: "\"enter\" | \"mod+enter\"",
    description: "Which keys submit; the other inserts a new line."
  },
  {
    name: "onSubmit",
    type: "(value, details) => void",
    description: "Runs on the submit shortcut instead of submitting the form."
  },
  { name: "value / defaultValue", type: "string", description: "Controlled or starting text." },
  { name: "disabled / readOnly", type: "boolean", default: "false", description: "Same as Input." }
] as const

export default function TextareaPage() {
  return (
    <>
      <Section title="Default">
        <Preview
          code={`<Field invalid={left < 0}>\n  <FieldLabel>Bio <span>{left} left</span></FieldLabel>\n  <Textarea value={bio} onValueChange={setBio} />\n  <FieldDescription>Shown on your public profile.</FieldDescription>\n</Field>`}
        >
          <Bio />
        </Preview>
      </Section>

      <Section title="Auto-resize">
        <Preview code={`<Textarea defaultValue="…" />`}>
          <Textarea
            className="max-w-96"
            aria-label="Release notes"
            defaultValue={"Added dark mode to the settings page.\nFixed the sidebar flicker on first load.\nUpdated the billing copy."}
          />
        </Preview>
      </Section>

      <Section title="Submit with ⌘ Enter">
        <Preview
          height="lg"
          code={`<Textarea
  value={draft}
  onValueChange={setDraft}
  onSubmit={post}
  submitShortcut="mod+enter"
  placeholder="Write a comment"
/>`}
        >
          <CommentThread />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={`<Textarea disabled />\n<Field invalid><Textarea /></Field>`}>
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field disabled>
              <FieldLabel>Disabled</FieldLabel>
              <Textarea defaultValue="Locked while the invoice is being processed." />
            </Field>
            <Field invalid>
              <FieldLabel>Invalid</FieldLabel>
              <Textarea defaultValue="<script>" />
              <FieldError>Remove the HTML tags</FieldError>
            </Field>
            <Field>
              <FieldLabel>Read-only</FieldLabel>
              <Textarea readOnly defaultValue="Invoices are emailed on the first of each month." />
            </Field>
            <Field>
              <FieldLabel>Long text</FieldLabel>
              <Textarea
                defaultValue={"Line one of a long note.\nLine two keeps going.\nLine three.\nLine four.\nLine five.\nLine six.\nLine seven.\nLine eight.\nLine nine.\nLine ten, and now it scrolls inside the well instead of growing."}
              />
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
