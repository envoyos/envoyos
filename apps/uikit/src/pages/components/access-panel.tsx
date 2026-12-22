/**
 * The Access panel page of the UI kit catalog. A single task with a brand header and appearance controls.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import Appearance, { source as appearanceSource } from "../../examples/access-panel/Appearance.tsx?example"
import SharedDocument, { source as sharedDocumentSource } from "../../examples/access-panel/SharedDocument.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Access panel",
  group: "Layout",
  order: 5,
  lead: "A single task with a brand header and appearance controls."
}

/**
 * Renders the Access panel page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
