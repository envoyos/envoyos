/**
 * The Skeleton page of the UI kit catalog. Loading placeholders drawn from the real component.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Boxes, { source as boxesSource } from "../../examples/skeleton/Boxes.tsx?example"
import Measured, { source as measuredSource } from "../../examples/skeleton/Measured.tsx?example"
import Suspended, { source as suspendedSource } from "../../examples/skeleton/Suspended.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Skeleton",
  group: "Feedback",
  order: 4,
  lead: "Loading placeholders drawn from the real component.",
  uses: ["skullet"]
}

const PROPS = [
  { name: "data", type: "T | null | undefined", description: "Skeleton: loading while empty." },
  { name: "sample", type: "T", description: "Skeleton: stand-in data the shape is measured from." },
  {
    name: "children",
    type: "(data: T) => ReactNode",
    description: "Skeleton: renders the real component."
  },
  { name: "loading", type: "boolean", description: "Skeleton: force the skeleton." },
  { name: "label", type: "string", description: "Skeleton: what screen readers hear instead." },
  {
    name: "width / height / radius",
    type: "number | string",
    description: "SkeletonBox: a single bar."
  },
  {
    name: "reveal",
    type: "\"smart\" | \"together\" | \"sequence\" | \"sweep\" | RevealSpec",
    description: "SkeletonProvider: how content replaces bars."
  }
] as const

/**
 * Renders the Skeleton page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SkeletonPage() {
  return (
    <>
      <Section title="Measured">
        <Preview height="lg" code={measuredSource}>
          <Measured />
        </Preview>
      </Section>

      <Section title="Suspense">
        <Preview height="lg" code={suspendedSource}>
          <Suspended />
        </Preview>
      </Section>

      <Section title="Boxes">
        <Preview code={boxesSource}>
          <Boxes />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
