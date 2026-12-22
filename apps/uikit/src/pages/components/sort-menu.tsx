/**
 * The Sort menu page of the UI kit catalog. How a list is ordered: a small quiet button naming the order in use, and
 * a menu of the others.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Sorted, { source as sortedSource } from "../../examples/sort-menu/Sorted.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Sort menu",
  group: "Forms",
  order: 24,
  lead: "How a list is ordered: a small quiet button naming the order in use, and a menu of the others.",
  uses: ["@ui-sdk/react/menu"]
}

const PROPS = [
  {
    name: "options",
    type: "ReadonlyArray<{ value, label }>",
    description: "The orders offered, in the menu's order."
  },
  { name: "value", type: "string", description: "The order in use, named on the button and checked in the menu." },
  { name: "onValueChange", type: "(value) => void", description: "Runs with the order picked." },
  { name: "label", type: "string", default: "\"Sort\"", description: "What is sorted: the menu's title." }
] as const

/**
 * Renders the Sort menu page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SortMenuPage() {
  return (
    <>
      <Section title="Sorting a list">
        <Preview height="md" code={sortedSource}>
          <Sorted />
        </Preview>
        <Note>
          Home sorts its suggestions with it, beside the page title. Quieter than a segmented control, so the title and
          tabs lead; a sheet on small touch screens.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
