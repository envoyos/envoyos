/**
 * The Input page of the UI kit catalog. A text field.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { TextLink } from "../../docs/text-link.tsx"
import CharacterLimit, { source as characterLimitSource } from "../../examples/input/CharacterLimit.tsx?example"
import Default, { source as defaultSource } from "../../examples/input/Default.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/input/Sizes.tsx?example"
import States, { source as statesSource } from "../../examples/input/States.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Input",
  group: "Forms",
  order: 1,
  lead: "A text field.",
  uses: ["@ui-sdk/react/input"]
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 40px tall. md and lg grow to 44px on touch screens."
  },
  { name: "value", type: "string", description: "The value, for a controlled field." },
  {
    name: "defaultValue",
    type: "string",
    description: "The starting value."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when the value changes."
  },
  { name: "disabled", type: "boolean", default: "false", description: "Dims it and stops input." },
  {
    name: "readOnly",
    type: "boolean",
    default: "false",
    description: "Focusable and submitted, but fixed."
  },
  {
    name: "aria-invalid",
    type: "boolean",
    description: "Set by a Field when invalid; tints the well red."
  }
] as const

/**
 * Renders the Input page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function InputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={defaultSource}>
          <Default />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="With help and errors">
        <Preview code={characterLimitSource}>
          <CharacterLimit />
        </Preview>
        <Note>
          To validate an email or any other value on submit, use TanStack Form with Effect Schema, as the{" "}
          <TextLink section="components" slug="form">Form</TextLink> page shows.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
