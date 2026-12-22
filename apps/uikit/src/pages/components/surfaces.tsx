/**
 * The Control states page of the UI kit catalog. Compare the same controls on a page, on a card and inside overlays.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Overlays, { source as overlaysSource } from "../../examples/surfaces/Overlays.tsx?example"
import PageAndCard, { source as pageAndCardSource } from "../../examples/surfaces/PageAndCard.tsx?example"
import Unavailable, { source as unavailableSource } from "../../examples/surfaces/Unavailable.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Control states",
  group: "Forms",
  order: 27,
  lead: "Compare the same controls on a page, on a card and inside overlays."
}

const PROPS = [
  {
    name: "invalid",
    type: "boolean",
    description: "On Field: tints the label and control red and shows FieldError."
  },
  {
    name: "disabled",
    type: "boolean",
    description: "On a control or Field. A Label around a disabled control dims the whole row once."
  },
  {
    name: "loading",
    type: "boolean",
    default: "false",
    description: "On Button: shows a spinner and ignores presses."
  },
  {
    name: "defaultChecked",
    type: "boolean | \"indeterminate\"",
    description: "On Checkbox: \"indeterminate\" draws the mixed state."
  }
] as const

/**
 * Renders the Control states page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SurfacesPage() {
  return (
    <>
      <Section title="Page and card" lead="Clear the title to check validation. Use Tab to inspect keyboard focus.">
        <Preview height="lg" code={pageAndCardSource}>
          <PageAndCard />
        </Preview>
      </Section>

      <Section title="Overlays">
        <Preview code={overlaysSource}>
          <Overlays />
        </Preview>
      </Section>

      <Section title="Unavailable and pending">
        <Preview code={unavailableSource}>
          <Unavailable />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
