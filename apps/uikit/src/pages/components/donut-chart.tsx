/**
 * The Donut and gauge page of the UI kit catalog. Parts of a whole, and progress toward a cap.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Gauges, { source as gaugesSource } from "../../examples/donut-chart/Gauges.tsx?example"
import TrafficSources, { source as trafficSourcesSource } from "../../examples/donut-chart/TrafficSources.tsx?example"
import WithoutLegend, { source as withoutLegendSource } from "../../examples/donut-chart/WithoutLegend.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Donut and gauge",
  group: "Data",
  order: 2,
  lead: "Parts of a whole, and progress toward a cap.",
  uses: ["@tanstack/charts", "motion"]
}

const DONUT_PROPS = [
  {
    name: "segments",
    type: "readonly DonutSegment[]",
    description: "key, label, value, optional color and icon."
  },
  { name: "label", type: "string", description: "Read to screen readers in place of the drawing." },
  {
    name: "centerLabel",
    type: "string",
    default: "\"Total\"",
    description: "Under the total; replaced by the hovered segment's label."
  },
  { name: "size", type: "number", default: "200", description: "Ring diameter." },
  {
    name: "thickness",
    type: "number",
    default: "22",
    description: "Ring width; the hovered segment grows by 4."
  },
  {
    name: "legend",
    type: "boolean",
    default: "true",
    description: "Rows beside the ring that highlight with it."
  }
] as const

const GAUGE_PROPS = [
  { name: "value", type: "number", description: "Current value; the ring springs to it." },
  { name: "max", type: "number", default: "100", description: "The cap." },
  { name: "label", type: "string", description: "Names the meter for screen readers." },
  { name: "caption", type: "string", description: "Under the figure." },
  { name: "color", type: "ChartColor", default: "\"accent\"", description: "Ring color." }
] as const

/**
 * Renders the Donut and gauge page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function DonutChartPage() {
  return (
    <>
      <Section title="Traffic by source">
        <Preview height="xl" code={trafficSourcesSource}>
          <TrafficSources />
        </Preview>
      </Section>

      <Section title="Without a legend">
        <Preview code={withoutLegendSource}>
          <WithoutLegend />
        </Preview>
      </Section>

      <Section title="Gauge">
        <Preview height="lg" code={gaugesSource}>
          <Gauges />
        </Preview>
      </Section>

      <Section title="DonutChart props">
        <PropsTable rows={DONUT_PROPS} />
      </Section>
      <Section title="RadialGauge props">
        <PropsTable rows={GAUGE_PROPS} />
      </Section>
    </>
  )
}
