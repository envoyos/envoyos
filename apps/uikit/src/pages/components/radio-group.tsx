/**
 * The Radio group page of the UI kit catalog. Pick one option from a list.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/radio-group/Basic.tsx?example"
import Cards, { source as cardsSource } from "../../examples/radio-group/Cards.tsx?example"
import States, { source as statesSource } from "../../examples/radio-group/States.tsx?example"
import Trailing, { source as trailingSource } from "../../examples/radio-group/Trailing.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Radio group",
  group: "Forms",
  order: 10,
  lead: "Pick one option from a list.",
  uses: ["@ui-sdk/react/radio", "web-haptics"]
}

const PROPS = [
  {
    name: "value / defaultValue",
    type: "string | null",
    description: "The checked radio's value."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when selection changes."
  },
  { name: "loop", type: "boolean", default: "true", description: "Arrow keys wrap around." },
  { name: "Radio value", type: "string", description: "Required on each Radio and RadioCard." },
  {
    name: "RadioCard title / description / trailing / icon",
    type: "ReactNode",
    description: "The row's content."
  }
] as const

/**
 * Renders the Radio group page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function RadioGroupPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Cards">
        <Preview height="lg" code={cardsSource}>
          <Cards />
        </Preview>
      </Section>

      <Section title="With a trailing value">
        <Preview height="lg" code={trailingSource}>
          <Trailing />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
