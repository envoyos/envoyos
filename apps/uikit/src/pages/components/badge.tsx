/**
 * The Badge page of the UI kit catalog. Short status pills.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Counts, { source as countsSource } from "../../examples/badge/Counts.tsx?example"
import EveryTone, { source as everyToneSource } from "../../examples/badge/EveryTone.tsx?example"
import OnColor, { source as onColorSource } from "../../examples/badge/OnColor.tsx?example"
import SizesAndIcons, { source as sizesAndIconsSource } from "../../examples/badge/SizesAndIcons.tsx?example"
import Tones, { source as tonesSource } from "../../examples/badge/Tones.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Badge",
  group: "Feedback",
  order: 3,
  lead: "Short status pills."
}

const PROPS = [
  {
    name: "tone",
    type:
      "\"neutral\" | \"live\" | \"paused\" | \"accent\" | \"danger\" | \"info\" | \"solid\" | \"outline\" | \"glass\"",
    default: "\"neutral\"",
    description: "Meaning, carried by tint."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "18, 20 or 24px tall."
  },
  {
    name: "dot",
    type: "boolean | \"pulse\"",
    default: "false",
    description: "Leading status dot; pulse adds a slow ring."
  },
  { name: "count", type: "number", description: "BadgeCount: the number shown." },
  { name: "max", type: "number", default: "99", description: "BadgeCount: above this shows max+." }
] as const

/**
 * Renders the Badge page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function BadgePage() {
  return (
    <>
      <Section title="Tones">
        <Preview code={tonesSource}>
          <Tones />
        </Preview>
      </Section>

      <Section title="Sizes and icons">
        <Preview code={sizesAndIconsSource}>
          <SizesAndIcons />
        </Preview>
      </Section>

      <Section title="Every tone at every size">
        <Preview code={everyToneSource}>
          <EveryTone />
        </Preview>
      </Section>

      <Section title="On color">
        <Preview code={onColorSource}>
          <OnColor />
        </Preview>
      </Section>

      <Section title="Counts">
        <Preview height="lg" code={countsSource}>
          <Counts />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
