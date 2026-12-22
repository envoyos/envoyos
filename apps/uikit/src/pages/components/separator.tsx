/**
 * The Separator page of the UI kit catalog. A hairline between groups. Use sparingly.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Horizontal, { source as horizontalSource } from "../../examples/separator/Horizontal.tsx?example"
import Vertical, { source as verticalSource } from "../../examples/separator/Vertical.tsx?example"
import WithLabel, { source as withLabelSource } from "../../examples/separator/WithLabel.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Separator",
  group: "Layout",
  order: 1,
  lead: "A hairline between groups. Use sparingly.",
  uses: ["@ui-sdk/react/separator"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Vertical takes the row's height."
  },
  { name: "label", type: "ReactNode", description: "Text in the middle of a horizontal rule." }
] as const

/**
 * Renders the Separator page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SeparatorPage() {
  return (
    <>
      <Section title="Horizontal">
        <Preview code={horizontalSource}>
          <Horizontal />
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview code={verticalSource}>
          <Vertical />
        </Preview>
      </Section>

      <Section title="With a label">
        <Preview code={withLabelSource}>
          <WithLabel />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
