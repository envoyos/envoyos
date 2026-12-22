/**
 * The Checkbox page of the UI kit catalog. Toggles one option, or a group.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ParentGroup, { source as parentGroupSource } from "../../examples/checkbox/ParentGroup.tsx?example"
import States, { source as statesSource } from "../../examples/checkbox/States.tsx?example"
import WithLabel, { source as withLabelSource } from "../../examples/checkbox/WithLabel.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Checkbox",
  group: "Forms",
  order: 9,
  lead: "Toggles one option, or a group.",
  uses: ["@ui-sdk/react/checkbox", "motion", "web-haptics"]
}

const PROPS = [
  {
    name: "checked / defaultChecked",
    type: "boolean | \"indeterminate\"",
    description: "Controlled or starting state."
  },
  {
    name: "onCheckedChange",
    type: "(checked, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "parent",
    type: "boolean",
    description: "Inside a CheckboxGroup: checks or clears all, and shows mixed."
  },
  {
    name: "disabled / readOnly / required",
    type: "boolean",
    default: "false",
    description: "Native form behaviour."
  },
  { name: "name / value", type: "string", description: "What it submits while checked." }
] as const

/**
 * Renders the Checkbox page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CheckboxPage() {
  return (
    <>
      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="With a label">
        <Preview height="lg" code={withLabelSource}>
          <WithLabel />
        </Preview>
      </Section>

      <Section title="Group with a parent">
        <Preview height="lg" code={parentGroupSource}>
          <ParentGroup />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
