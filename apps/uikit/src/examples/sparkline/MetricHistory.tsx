/**
 * Sparkline example: metric cards with a short history under each figure.
 * @stability unstable
 * @since 0.0.1
 */
import { Sparkline } from "@envoyos/ui/sparkline"

const METRICS = [
  { label: "Latency", value: "54 ms", tone: "text-accent", points: [8, 11, 9, 5, 7, 6, 7, 5, 9, 6, 5, 5.4] },
  { label: "Throughput", value: "82/s", tone: "text-valid", points: [22, 21, 28, 27, 31, 57, 55, 74, 72, 82] },
  { label: "Errors", value: "0", tone: "text-fg-muted", points: [0, 0, 0, 0] }
] as const

/**
 * Metric cards with a short history under each figure.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function MetricHistory() {
  return METRICS.map((metric) => (
    <div key={metric.label} className="w-48 rounded-xl bg-panel p-4 shadow-card">
      <p className="text-xs text-fg-muted">{metric.label}</p>
      <strong className="text-lg font-medium">{metric.value}</strong>
      <Sparkline values={metric.points} className={`${metric.tone} mt-4`} />
    </div>
  ))
}
