/**
 * The Reorder list page of the UI kit catalog. Drag a handle or focus it and use the up and down arrows.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import Applications, { source as applicationsSource } from "../../examples/reorder-list/Applications.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Reorder list",
  group: "Layout",
  order: 6,
  lead: "Drag a handle or focus it and use the up and down arrows."
}

/**
 * Renders the Reorder list page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ReorderPage() {
  return (
    <Section title="Arrange applications">
      <Preview code={applicationsSource}>
        <Applications />
      </Preview>
    </Section>
  )
}
