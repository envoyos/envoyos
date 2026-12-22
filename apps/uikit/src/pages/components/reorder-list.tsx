import { Preview, Section } from "../../docs/kit.tsx"
import Applications, { source as applicationsSource } from "../../examples/reorder-list/Applications.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Reorder list",
  group: "Layout",
  order: 6,
  lead: "Drag a handle or focus it and use the up and down arrows."
}

export default function ReorderPage() {
  return (
    <Section title="Arrange applications">
      <Preview code={applicationsSource}>
        <Applications />
      </Preview>
    </Section>
  )
}
