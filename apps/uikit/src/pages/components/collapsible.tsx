/**
 * The Collapsible page of the UI kit catalog. One panel behind one trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AdvancedSettings, {
  source as advancedSettingsSource
} from "../../examples/collapsible/AdvancedSettings.tsx?example"
import Disabled, { source as disabledSource } from "../../examples/collapsible/Disabled.tsx?example"
import MoreOptions, { source as moreOptionsSource } from "../../examples/collapsible/MoreOptions.tsx?example"
import ShowMore, { source as showMoreSource } from "../../examples/collapsible/ShowMore.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Collapsible",
  group: "Display",
  order: 6,
  lead: "One panel behind one trigger.",
  uses: ["@ui-sdk/react/collapsible"]
}

const PROPS = [
  {
    name: "open / defaultOpen",
    type: "boolean",
    description: "Collapsible: control or seed the state."
  },
  {
    name: "onOpenChange",
    type: "(open, details) => void",
    description: "Collapsible: runs when it wants to change."
  },
  {
    name: "chevron",
    type: "boolean",
    default: "true",
    description: "CollapsibleTrigger: trailing chevron that flips."
  },
  {
    name: "label / trailing",
    type: "ReactNode",
    description: "Disclosure: the line's text and what stays at its end."
  },
  {
    name: "keepMounted",
    type: "boolean",
    description: "CollapsiblePanel: keep content in the page while closed."
  }
] as const

/**
 * Renders the Collapsible page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CollapsiblePage() {
  return (
    <>
      <Section title="Advanced settings">
        <Preview height="lg" code={advancedSettingsSource}>
          <AdvancedSettings />
        </Preview>
      </Section>

      <Section title="Show more">
        <Preview code={showMoreSource}>
          <ShowMore />
        </Preview>
      </Section>

      <Section title="More options">
        <Preview code={moreOptionsSource}>
          <MoreOptions />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview height="sm" code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
