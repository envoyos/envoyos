/**
 * The Charts page of the UI kit catalog. Area, line and bar charts with a headline figure.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Bars, { source as barsSource } from "../../examples/charts/Bars.tsx?example"
import Devices, { source as devicesSource } from "../../examples/charts/Devices.tsx?example"
import Runs, { source as runsSource } from "../../examples/charts/Runs.tsx?example"
import Sparklines, { source as sparklinesSource } from "../../examples/charts/Sparklines.tsx?example"
import Visitors, { source as visitorsSource } from "../../examples/charts/Visitors.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Charts",
  group: "Data",
  order: 1,
  lead: "Area, line and bar charts with a headline figure.",
  uses: ["@tanstack/charts"]
}

const CHART_PROPS = [
  { name: "type", type: "\"area\" | \"line\" | \"bar\"", default: "\"area\"", description: "Mark shape." },
  {
    name: "labels",
    type: "readonly string[]",
    description: "One per point or bar, along the x axis."
  },
  {
    name: "series",
    type: "readonly ChartSeries[]",
    description: "Each with key, label, values and an optional color."
  },
  { name: "label", type: "string", description: "Read to screen readers in place of the drawing." },
  {
    name: "height",
    type: "number",
    default: "240",
    description: "Total height including axis labels."
  },
  {
    name: "format",
    type: "(value: number) => string",
    default: "compact",
    description: "Tooltip values."
  },
  {
    name: "axisFormat",
    type: "(value: number) => string",
    default: "compact",
    description: "Y axis ticks."
  }
] as const

const CARD_PROPS = [
  { name: "title", type: "string", description: "What the figure measures." },
  { name: "value", type: "string", description: "The figure; morphs when it changes." },
  { name: "delta", type: "string", description: "Change against the previous range." },
  {
    name: "trend",
    type: "\"up\" | \"down\" | \"flat\"",
    default: "\"up\"",
    description: "Colors the delta."
  },
  {
    name: "actions",
    type: "ReactNode",
    description: "Top-right controls, usually a range picker."
  }
] as const

/**
 * Renders the Charts page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ChartsPage() {
  return (
    <>
      <Section title="Area">
        <Preview height="xl" className="block p-4 sm:p-6" code={visitorsSource}>
          <Visitors />
        </Preview>
      </Section>

      <Section title="Line">
        <Preview height="xl" className="block p-4 sm:p-6" code={devicesSource}>
          <Devices />
        </Preview>
      </Section>

      <Section title="Status distribution">
        <Preview code={runsSource}>
          <Runs />
        </Preview>
      </Section>

      <Section title="Bar">
        <Preview height="xl" className="block p-4 sm:p-6" code={barsSource}>
          <Bars />
        </Preview>
      </Section>

      <Section title="Sparklines">
        <Preview height="sm" className="block p-4 sm:p-6" code={sparklinesSource}>
          <Sparklines />
        </Preview>
      </Section>

      <Section title="Chart props">
        <PropsTable rows={CHART_PROPS} />
      </Section>
      <Section title="ChartCard props">
        <PropsTable rows={CARD_PROPS} />
      </Section>
    </>
  )
}
