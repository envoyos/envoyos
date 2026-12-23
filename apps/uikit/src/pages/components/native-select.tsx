/**
 * The Native select page of the UI kit catalog. The browser's own select, styled like Input.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import InField, { source as inFieldSource } from "../../examples/native-select/InField.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/native-select/Sizes.tsx?example"
import States, { source as statesSource } from "../../examples/native-select/States.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Native select",
  group: "Forms",
  order: 18,
  lead: "The browser's own select, styled like Input.",
  uses: ["@ui-sdk/react/field"]
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 40px tall. md and lg grow to 44px on touch screens, like Input."
  },
  {
    name: "aria-invalid",
    type: "boolean",
    description: "Tints it red."
  },
  { name: "disabled", type: "boolean", description: "Or from the surrounding Field." },
  {
    name: "…select props",
    type: "ComponentProps<\"select\">",
    description: "Any native select prop."
  }
] as const

/**
 * Renders the Native select page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function NativeSelectPage() {
  return (
    <>
      <Section title="In a field">
        <Preview code={inFieldSource}>
          <InField />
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

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
