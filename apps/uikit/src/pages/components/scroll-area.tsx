/**
 * The Scroll area page of the UI kit catalog. Custom scrollbars that fade when idle.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Horizontal, { source as horizontalSource } from "../../examples/scroll-area/Horizontal.tsx?example"
import Vertical, { source as verticalSource } from "../../examples/scroll-area/Vertical.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Scroll area",
  group: "Layout",
  order: 2,
  lead: "Custom scrollbars that fade when idle.",
  uses: ["@ui-sdk/react/scroll-area"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"vertical\" | \"horizontal\" | \"both\"",
    default: "\"vertical\"",
    description: "Which scrollbars to draw."
  },
  {
    name: "type",
    type: "\"auto\" | \"always\" | \"scroll\" | \"hover\"",
    default: "\"hover\"",
    description: "When scrollbars show."
  },
  {
    name: "fade",
    type: "boolean",
    default: "true",
    description: "Mask the edges content hides behind."
  },
  {
    name: "scrollHideDelay",
    type: "number",
    description: "How long bars linger after scrolling, in ms."
  },
  { name: "viewportClassName", type: "string", description: "Classes for the scrolling element." }
] as const

/**
 * Renders the Scroll area page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ScrollAreaPage() {
  return (
    <>
      <Section title="Vertical">
        <Preview height="lg" code={verticalSource}>
          <Vertical />
        </Preview>
      </Section>

      <Section title="Horizontal">
        <Preview code={horizontalSource}>
          <Horizontal />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
