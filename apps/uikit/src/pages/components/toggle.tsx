/**
 * The Toggle page of the UI kit catalog. A button that stays pressed.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Fill, { source as fillSource } from "../../examples/toggle/Fill.tsx?example"
import IconOnly, { source as iconOnlySource } from "../../examples/toggle/IconOnly.tsx?example"
import Off, { source as offSource } from "../../examples/toggle/Off.tsx?example"
import TextControls, { source as textControlsSource } from "../../examples/toggle/TextControls.tsx?example"
import Variants, { source as variantsSource } from "../../examples/toggle/Variants.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Toggle",
  group: "Forms",
  order: 12,
  lead: "A button that stays pressed.",
  uses: ["@ui-sdk/react/toggle", "web-haptics"]
}

const PROPS = [
  {
    name: "pressed / defaultPressed",
    type: "boolean",
    description: "Controlled or starting state."
  },
  {
    name: "onPressedChange",
    type: "(pressed, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "variant",
    type: "\"ghost\" | \"outline\" | \"solid\" | \"fill\"",
    default: "\"ghost\"",
    description: "How the pressed state shows. Fill fills the icon in."
  },
  {
    name: "tone",
    type: "\"accent\" | \"danger\" | \"warning\"",
    default: "\"accent\"",
    description: "The color of a fill toggle's icon."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 40px on desktop, from the --control-* scale."
  },
  {
    name: "ToggleGroup multiple",
    type: "boolean",
    default: "false",
    description: "Allow several pressed at once."
  },
  {
    name: "ToggleGroup value / defaultValue",
    type: "string[]",
    description: "The pressed toggles' values."
  }
] as const

/**
 * Renders the Toggle page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TogglePage() {
  return (
    <>
      <Section title="Variants">
        <Preview code={variantsSource}>
          <Variants />
        </Preview>
      </Section>

      <Section title="Off">
        <Preview code={offSource}>
          <Off />
        </Preview>
      </Section>

      <Section title="Fill" lead="Outlined when off, filled in its tone when on.">
        <Preview code={fillSource}>
          <Fill />
        </Preview>
      </Section>

      <Section title="Icon only">
        <Preview code={iconOnlySource}>
          <IconOnly />
        </Preview>
      </Section>

      <Section title="Group">
        <Preview code={textControlsSource}>
          <TextControls />
        </Preview>
        <Note tone="do">
          Import ToggleGroup and ToggleGroupItem from @envoyos/ui/toggle-group. Use a ToggleGroup for formatting
          toggles, and a SegmentedControl to pick one choice from two to five.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
