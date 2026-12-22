import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AdvancedSettings, {
  source as advancedSettingsSource
} from "../../examples/collapsible/AdvancedSettings.tsx?example"
import Disabled, { source as disabledSource } from "../../examples/collapsible/Disabled.tsx?example"
import ShowMore, { source as showMoreSource } from "../../examples/collapsible/ShowMore.tsx?example"
import type { PageMeta } from "../../registry.ts"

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
    name: "keepMounted",
    type: "boolean",
    description: "CollapsiblePanel: keep content in the page while closed."
  }
] as const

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
