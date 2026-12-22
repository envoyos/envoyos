import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import InContext, { source as inContextSource } from "../../examples/spinner/InContext.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/spinner/Sizes.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Spinner",
  group: "Feedback",
  order: 7,
  lead: "Shows that something is loading."
}

const PROPS = [
  { name: "size", type: "number", default: "16", description: "Width and height in px." },
  {
    name: "label",
    type: "string",
    description: "Accessible name. Leave unset inside a control that already says it's busy."
  }
] as const

export default function SpinnerPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="In context">
        <Preview code={inContextSource}>
          <InContext />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
