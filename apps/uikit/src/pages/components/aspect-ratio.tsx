import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Ratios, { source as ratiosSource } from "../../examples/aspect-ratio/Ratios.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Aspect ratio",
  group: "Layout",
  order: 3,
  lead: "Holds media to a ratio so layout never shifts."
}

const PROPS = [
  { name: "ratio", type: "number", default: "1", description: "Width over height, like 16 / 9." }
] as const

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
