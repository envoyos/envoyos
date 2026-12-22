/**
 * The Button page of the UI kit catalog. Triggers an action. Async handlers show a pending state.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Disabled, { source as disabledSource } from "../../examples/button/Disabled.tsx?example"
import IconButtons, { source as iconButtonsSource } from "../../examples/button/IconButtons.tsx?example"
import LongLabels, { source as longLabelsSource } from "../../examples/button/LongLabels.tsx?example"
import OnCard, { source as onCardSource } from "../../examples/button/OnCard.tsx?example"
import Pending, { source as pendingSource } from "../../examples/button/Pending.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/button/Sizes.tsx?example"
import Variants, { source as variantsSource } from "../../examples/button/Variants.tsx?example"
import WithIcons, { source as withIconsSource } from "../../examples/button/WithIcons.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Button",
  group: "Actions",
  order: 1,
  lead: "Triggers an action. Async handlers show a pending state.",
  uses: ["@ui-sdk/react/button", "web-haptics"]
}

const PROPS = [
  {
    name: "variant",
    type:
      "\"primary\" | \"secondary\" | \"soft\" | \"outline\" | \"ghost\" | \"accent\" | \"danger\" | \"danger-soft\" | \"link\" | \"unstyled\"",
    default: "\"primary\"",
    description:
      "Visual weight. \"unstyled\" keeps only the focus ring, for a custom surface that lays out its own children."
  },
  {
    name: "size",
    type:
      "\"xs\" | \"sm\" | \"md\" | \"lg\" | \"xl\" | \"icon-xs\" | \"icon-sm\" | \"icon\" | \"icon-lg\" | \"custom\"",
    default: "\"md\"",
    description: "Height and padding. \"custom\" sets neither, so your classes do."
  },
  {
    name: "shape",
    type: "\"rounded\" | \"pill\"",
    default: "\"pill\"",
    description: "Use rounded corners for rectangular controls."
  },
  { name: "block", type: "boolean", default: "false", description: "Fill the container width." },
  {
    name: "loading",
    type: "boolean",
    default: "false",
    description: "Show the spinner for state you track yourself."
  },
  {
    name: "haptic",
    type: "HapticKind | false",
    default: "\"light\"",
    description: "Tap feedback on supported phones."
  },
  {
    name: "onClick",
    type: "(event, details) => unknown",
    description: "Return a Promise to keep the button pending until it settles."
  },
  {
    name: "pendingAnnouncement",
    type: "string",
    default: "\"Loading\"",
    description: "What screen readers hear after a second of pending."
  }
] as const

/**
 * Renders the Button page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ButtonPage() {
  return (
    <>
      <Section title="Variants">
        <Preview code={variantsSource}>
          <Variants />
        </Preview>
      </Section>

      <Section title="On a card">
        <Preview className="p-4 sm:p-6" code={onCardSource}>
          <OnCard />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="With icons">
        <Preview code={withIconsSource}>
          <WithIcons />
        </Preview>
      </Section>

      <Section
        title="Icon buttons"
        lead="Name each with aria-label."
      >
        <Preview code={iconButtonsSource}>
          <IconButtons />
        </Preview>
      </Section>

      <Section
        title="Pending"
        lead="The width never changes while pending."
      >
        <Preview code={pendingSource}>
          <Pending />
        </Preview>
      </Section>

      <Section
        title="Disabled"
        lead="Keep it focusable when a tooltip explains why."
      >
        <Preview code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section
        title="Long and short labels"
        lead="Labels never wrap. Wrap one in a truncate span to clip it."
      >
        <Preview code={longLabelsSource}>
          <LongLabels />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
