/**
 * The Tabs page of the UI kit catalog. Switch between views of the same content.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ManyTabs, { source as manyTabsSource } from "../../examples/tabs/ManyTabs.tsx?example"
import Pill, { source as pillSource } from "../../examples/tabs/Pill.tsx?example"
import Underline, { source as underlineSource } from "../../examples/tabs/Underline.tsx?example"
import WithIcons, { source as withIconsSource } from "../../examples/tabs/WithIcons.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Tabs",
  group: "Navigation",
  order: 2,
  lead: "Switch between views of the same content.",
  uses: ["@ui-sdk/react/tabs"]
}

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The selected tab." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when the selection wants to change."
  },
  {
    name: "activation",
    type: "\"automatic\" | \"manual\"",
    default: "\"automatic\"",
    description: "Whether arrow keys select or only focus."
  },
  {
    name: "variant",
    type: "\"underline\" | \"pill\"",
    default: "\"underline\"",
    description: "On TabsList: a hairline with an ink bar, or a segmented track."
  },
  {
    name: "TabsPanels",
    type: "component",
    description: "Stacks panels in one cell so the outgoing one can fade over the incoming."
  },
  {
    name: "disabled",
    type: "boolean",
    description: "On TabsTab: focusable but can't be selected."
  }
] as const

/**
 * Renders the Tabs page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TabsPage() {
  return (
    <>
      <Section title="Underline">
        <Preview height="lg" code={underlineSource}>
          <Underline />
        </Preview>
      </Section>

      <Section title="Pill">
        <Preview code={pillSource}>
          <Pill />
        </Preview>
      </Section>

      <Section title="Many tabs">
        <Preview code={manyTabsSource}>
          <ManyTabs />
        </Preview>
      </Section>

      <Section title="With icons">
        <Preview code={withIconsSource}>
          <WithIcons />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Keep tab labels to one or two words. They're names of places, not instructions.
        </Note>
        <Note tone="dont">
          Don't use tabs for steps in a flow. People expect to jump between tabs freely.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
