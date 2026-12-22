import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ById, { source as byIdSource } from "../../examples/label/ById.tsx?example"
import Wrapping, { source as wrappingSource } from "../../examples/label/Wrapping.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Label",
  group: "Forms",
  order: 5,
  lead: "Names a control and focuses it when pressed.",
  uses: ["@ui-sdk/react/label"]
}

const PROPS = [
  {
    name: "htmlFor",
    type: "string",
    description: "The id of the control it names, when it doesn't wrap it."
  },
  { name: "children", type: "ReactNode", description: "Text, and optionally the control itself." }
] as const

export default function LabelPage() {
  return (
    <>
      <Section title="Wrapping a control">
        <Preview code={wrappingSource}>
          <Wrapping />
        </Preview>
      </Section>

      <Section title="By id" lead="For controls a native label can't reach.">
        <Preview code={byIdSource}>
          <ById />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
