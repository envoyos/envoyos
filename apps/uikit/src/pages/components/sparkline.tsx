import { Sparkline } from "@envoyos/ui/sparkline"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Sparkline",
  group: "Data",
  lead: "Show a short series of readings beside a metric."
}
export default function TrendPage() {
  return (
    <Section title="Metric history">
      <Preview code={"<Sparkline points={[8, 11, 9, 5, 7, 6]} />"}>
        {[
          { label: "Latency", value: "54 ms", tone: "text-accent", points: [8, 11, 9, 5, 7, 6, 7, 5, 9, 6, 5, 5.4] },
          { label: "Throughput", value: "82/s", tone: "text-valid", points: [22, 21, 28, 27, 31, 57, 55, 74, 72, 82] },
          { label: "Errors", value: "0", tone: "text-fg-muted", points: [0, 0, 0, 0] }
        ].map((item) => (
          <div key={item.label} className="w-48 rounded-xl bg-panel p-4 shadow-card">
            <p className="text-xs text-fg-muted">{item.label}</p>
            <strong className="text-lg font-medium">{item.value}</strong>
            <Sparkline points={item.points} className={item.tone + " mt-4"} />
          </div>
        ))}
      </Preview>
    </Section>
  )
}
