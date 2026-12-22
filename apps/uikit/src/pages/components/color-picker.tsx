/**
 * The Color picker page of the UI kit catalog. A swatch that opens presets, a hex field and red, green and blue
 * sliders.
 * @stability unstable
 * @since 0.0.1
 */
/**
 * The Color picker catalog page.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import CustomSwatches, { source as customSwatchesSource } from "../../examples/color-picker/CustomSwatches.tsx?example"
import Disabled, { source as disabledSource } from "../../examples/color-picker/Disabled.tsx?example"
import SceneColors, { source as sceneColorsSource } from "../../examples/color-picker/SceneColors.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * Where the Color picker page sits in the catalog.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Color picker",
  group: "Forms",
  order: 25,
  lead: "A swatch that opens presets, a hex field and red, green and blue sliders.",
  uses: ["@ui-sdk/react/color-picker", "@ui-sdk/react/popover"]
}

const PROPS = [
  {
    name: "value",
    type: "string",
    description: "Any CSS color, like #fff, #3B82F6 or oklch(0.62 0.19 259)."
  },
  {
    name: "onValueChange",
    type: "(hex: string) => void",
    description: "Runs with the new color as lowercase six-digit hex."
  },
  {
    name: "aria-label",
    type: "string",
    description: "Required. Names the trigger and the popover, and heads the popover."
  },
  {
    name: "swatches",
    type: "ReadonlyArray<{ value, label }>",
    default: "ten named colors",
    description: "The presets. Each label is what screen readers hear."
  },
  {
    name: "disabled",
    type: "boolean",
    default: "false",
    description: "The trigger shows the color but opens nothing."
  },
  { name: "className", type: "string", description: "On the trigger, a 24px swatch by default." }
] as const

/**
 * The Color picker page: examples, props and accessibility notes.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
/**
 * Renders the Color picker page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ColorPickerPage() {
  return (
    <>
      <Section title="Default" lead="Press a swatch to edit its color. The hex field accepts any CSS color.">
        <Preview height="lg" code={sceneColorsSource}>
          <SceneColors />
        </Preview>
      </Section>

      <Section title="Custom presets">
        <Preview height="lg" code={customSwatchesSource}>
          <CustomSwatches />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section title="Accessibility">
        <Note>
          The trigger is a button named by aria-label. The presets are a group of named swatches, and each slider and
          number field is labeled by its channel, so every value can be set from the keyboard. Show the hex value or a
          name next to the trigger, so color is not the only cue.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
