/**
 * The Accordion page of the UI kit catalog. Stacked panels that open one at a time or together.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Cards, { source as cardsSource } from "../../examples/accordion/Cards.tsx?example"
import Grouped, { source as groupedSource } from "../../examples/accordion/Grouped.tsx?example"
import Plain, { source as plainSource } from "../../examples/accordion/Plain.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Accordion",
  group: "Display",
  order: 5,
  lead: "Stacked panels that open one at a time or together.",
  uses: ["@ui-sdk/react/accordion"]
}

const PROPS = [
  {
    name: "variant",
    type: "\"cards\" | \"grouped\" | \"plain\"",
    default: "\"cards\"",
    description: "FAQ pills, a settings card, or bare rows."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Allow several items open at once."
  },
  {
    name: "collapsible",
    type: "boolean",
    default: "true",
    description: "Let the only open item close."
  },
  { name: "defaultValue", type: "string[]", description: "Items open at first." },
  { name: "value / onValueChange", type: "string[]", description: "Control which items are open." },
  { name: "icon", type: "ReactNode", description: "AccordionTrigger: replaces the plus." }
] as const

/**
 * Renders the Accordion page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AccordionPage() {
  return (
    <>
      <Section title="Cards">
        <Preview height="xl" code={cardsSource}>
          <Cards />
        </Preview>
      </Section>

      <Section title="Grouped">
        <Preview height="xl" code={groupedSource}>
          <Grouped />
        </Preview>
      </Section>

      <Section title="Plain">
        <Preview height="lg" code={plainSource}>
          <Plain />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
