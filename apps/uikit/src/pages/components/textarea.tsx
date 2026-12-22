/**
 * The Textarea page of the UI kit catalog. A multi-line input that grows with its text.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AutoResize, { source as autoResizeSource } from "../../examples/textarea/AutoResize.tsx?example"
import Bio, { source as bioSource } from "../../examples/textarea/Bio.tsx?example"
import CommentThread, { source as commentThreadSource } from "../../examples/textarea/CommentThread.tsx?example"
import States, { source as statesSource } from "../../examples/textarea/States.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Textarea",
  group: "Forms",
  order: 3,
  lead: "A multi-line input that grows with its text.",
  uses: ["@ui-sdk/react/textarea"]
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

/**
 * Renders the Textarea page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TextareaPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={bioSource}>
          <Bio />
        </Preview>
      </Section>

      <Section title="Auto-resize">
        <Preview code={autoResizeSource}>
          <AutoResize />
        </Preview>
      </Section>

      <Section title="Submit with a shortcut">
        <Preview height="lg" code={commentThreadSource}>
          <CommentThread />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
