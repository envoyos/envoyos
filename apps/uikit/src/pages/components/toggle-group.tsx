/**
 * The Toggle group page of the UI kit catalog. Toggles that share one value.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Multiple, { source as multipleSource } from "../../examples/toggle-group/Multiple.tsx?example"
import Reactions, { source as reactionsSource } from "../../examples/toggle-group/Reactions.tsx?example"
import VariantsAndSizes, {
  source as variantsAndSizesSource
} from "../../examples/toggle-group/VariantsAndSizes.tsx?example"
import VerticalAndDisabled, {
  source as verticalAndDisabledSource
} from "../../examples/toggle-group/VerticalAndDisabled.tsx?example"
import ViewSwitch, { source as viewSwitchSource } from "../../examples/toggle-group/ViewSwitch.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Toggle group",
  group: "Forms",
  order: 14,
  lead: "Toggles that share one value.",
  uses: ["@ui-sdk/react/toggle", "web-haptics"]
}

const PROPS = [
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Allow several pressed at once."
  },
  { name: "value / defaultValue", type: "string[]", description: "The pressed items' values." },
  { name: "onValueChange", type: "(value, details) => void", description: "Also plays a selection haptic." },
  {
    name: "variant",
    type: "\"ghost\" | \"outline\" | \"solid\" | \"fill\"",
    default: "\"ghost\"",
    description: "How the items look. Fill fills the icon in."
  },
  {
    name: "tone",
    type: "\"accent\" | \"danger\" | \"warning\"",
    default: "\"accent\"",
    description: "The color of a fill item's icon; also on one item."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Item height: 24, 32 or 40px on desktop, from the --control-* scale."
  },
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between items."
  },
  { name: "disabled", type: "boolean", description: "On the group or on one item." },
  { name: "deselectable", type: "boolean", description: "Whether pressing the only pressed item releases it." }
] as const

/**
 * Renders the Toggle group page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ToggleGroupPage() {
  return (
    <>
      <Section title="Variants and sizes">
        <Preview height="lg" code={variantsAndSizesSource}>
          <VariantsAndSizes />
        </Preview>
        <Note tone="do">
          Use a ToggleGroup for formatting toggles, like bold and italic. To pick one choice from two to five, use a
          SegmentedControl.
        </Note>
      </Section>

      <Section title="Multiple">
        <Preview code={multipleSource}>
          <Multiple />
        </Preview>
      </Section>

      <Section title="Fill" lead="Each icon fills in its tone when picked.">
        <Preview code={reactionsSource}>
          <Reactions />
        </Preview>
      </Section>

      <Section title="With text, controlled">
        <Preview code={viewSwitchSource}>
          <ViewSwitch />
        </Preview>
      </Section>

      <Section title="Vertical and disabled">
        <Preview code={verticalAndDisabledSource}>
          <VerticalAndDisabled />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
