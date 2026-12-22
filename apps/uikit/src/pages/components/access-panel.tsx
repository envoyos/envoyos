import { Preview, Section } from "../../docs/kit.tsx"
import Appearance, { source as appearanceSource } from "../../examples/access-panel/Appearance.tsx?example"
import SharedDocument, { source as sharedDocumentSource } from "../../examples/access-panel/SharedDocument.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Access panel",
  group: "Layout",
  order: 5,
  lead: "A single task with a brand header and appearance controls."
}

export default function AccessPage() {
  return (
    <>
      <Section title="Shared document">
        <Preview code={sharedDocumentSource}>
          <SharedDocument />
        </Preview>
      </Section>

      <Section title="Appearance">
        <Preview code={appearanceSource}>
          <Appearance />
        </Preview>
      </Section>
    </>
  )
}
