import { Note, Preview, Section } from "../../docs/kit.tsx"
import Raised, { source as raisedSource } from "../../examples/icon-button/Raised.tsx?example"
import Toolbar, { source as toolbarSource } from "../../examples/icon-button/Toolbar.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Icon button",
  group: "Actions",
  order: 4,
  lead: "Give an icon a visible hint on hover and keyboard focus."
}

export default function IconButtonsPage() {
  return (
    <>
      <Section title="Toolbar actions">
        <Preview code={toolbarSource}>
          <Toolbar />
        </Preview>
        <Note tone="do">
          Use IconButton for every icon-only action. It is a 32px Button size="icon" with a tooltip that repeats its
          required aria-label, so it has the kit focus ring and haptics.
        </Note>
      </Section>

      <Section title="Raised">
        <Preview code={raisedSource}>
          <Raised />
        </Preview>
      </Section>
    </>
  )
}
