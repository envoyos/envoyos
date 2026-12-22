/**
 * The Aspect ratio page of the UI kit catalog. Holds media to a ratio so layout never shifts.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Ratios, { source as ratiosSource } from "../../examples/aspect-ratio/Ratios.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Aspect ratio",
  group: "Layout",
  order: 3,
  lead: "Holds media to a ratio so layout never shifts."
}

const PROPS = [
  { name: "ratio", type: "number", default: "1", description: "Width over height, like 16 / 9." }
] as const

/**
 * Renders the Aspect ratio page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AspectRatioPage() {
  return (
    <>
      <Section title="Ratios">
        <Preview height="lg" code={ratiosSource}>
          <Ratios />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
