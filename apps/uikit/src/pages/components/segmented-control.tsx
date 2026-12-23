/**
 * The Segmented control page of the UI kit catalog. Pick one option from a short row.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Disabled, { source as disabledSource } from "../../examples/segmented-control/Disabled.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/segmented-control/Sizes.tsx?example"
import StatusFilter, { source as statusFilterSource } from "../../examples/segmented-control/StatusFilter.tsx?example"
import SwitchingViews, {
  source as switchingViewsSource
} from "../../examples/segmented-control/SwitchingViews.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Segmented control",
  group: "Forms",
  order: 13,
  lead: "Pick one option from a short row.",
  uses: ["@ui-sdk/react/segmented-control", "web-haptics"]
}

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The checked item's value." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 40px tall. md and lg grow to 44px on touch screens."
  },
  {
    name: "block",
    type: "boolean",
    default: "false",
    description: "Fill the width; items share it equally."
  },
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which way items run."
  }
] as const

/**
 * Renders the Segmented control page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SegmentedControlPage() {
  return (
    <>
      <Section title="Default">
        {/* Top-aligned and tall enough for every project, so a shorter list never moves the control. */}
        <Preview height="xl" className="items-start" code={statusFilterSource}>
          <StatusFilter />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section title="Sizes and icons">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="Switching views">
        <Preview height="lg" code={switchingViewsSource}>
          <SwitchingViews />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
