import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Counter, { source as counterSource } from "../../examples/text-morph/Counter.tsx?example"
import HeightAndSwap, { source as heightAndSwapSource } from "../../examples/text-morph/HeightAndSwap.tsx?example"
import Labels, { source as labelsSource } from "../../examples/text-morph/Labels.tsx?example"
import StatusText, { source as statusTextSource } from "../../examples/text-morph/StatusText.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Text morph",
  group: "Display",
  order: 2,
  lead: "Animates text changes letter by letter.",
  uses: ["torph"]
}

const PROPS = [
  { name: "children", type: "string", description: "The text. Change it and the morph runs." },
  {
    name: "duration",
    type: "number",
    default: "200",
    description: "Milliseconds, duration.reveal by default. Ignored with a spring."
  },
  {
    name: "ease",
    type: "string | { stiffness, damping, mass }",
    default: "cubic-bezier(0.19, 1, 0.22, 1)",
    description: "A CSS curve or a spring. Defaults to ease.snappy."
  },
  {
    name: "respectReducedMotion",
    type: "boolean",
    default: "true",
    description: "Swap instantly under reduced motion."
  },
  { name: "as", type: "string", default: "\"span\"", description: "Element to render." }
] as const

export default function TextMorphPage() {
  return (
    <>
      <Section title="Button labels">
        <Preview code={labelsSource}>
          <Labels />
        </Preview>
      </Section>

      <Section title="Counters">
        <Preview height="lg" code={counterSource}>
          <Counter />
        </Preview>
      </Section>

      <Section title="Status text">
        <Preview code={statusTextSource}>
          <StatusText />
        </Preview>
      </Section>

      <Section title="Height and swap">
        <Preview height="lg" code={heightAndSwapSource}>
          <HeightAndSwap />
        </Preview>
      </Section>

      <Note>
        Keep the accessible name equal to the text on screen. TextMorph renders the final string for screen readers.
      </Note>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
