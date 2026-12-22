/**
 * The Sparkline page of the UI kit catalog. Show a short series of readings beside a metric.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, Section } from "../../docs/kit.tsx"
import ColorAndEmpty, { source as colorAndEmptySource } from "../../examples/sparkline/ColorAndEmpty.tsx?example"
import MetricHistory, { source as metricHistorySource } from "../../examples/sparkline/MetricHistory.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Sparkline",
  group: "Data",
  order: 4,
  lead: "Show a short series of readings beside a metric."
}

/**
 * Renders the Sparkline page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TrendPage() {
  return (
    <>
      <Section title="Metric history">
        <Preview code={metricHistorySource}>
          <MetricHistory />
        </Preview>
      </Section>

      <Section title="Color and fewer than two readings">
        <Preview code={colorAndEmptySource}>
          <ColorAndEmpty />
        </Preview>
        <Note tone="do">
          Set <code>color</code> to a chart color, or a text color through{" "}
          <code>className</code>. With fewer than two values the sparkline keeps its 40px height and draws nothing, so
          callers need no guard.
        </Note>
      </Section>
    </>
  )
}
