import { Sparkline } from "@envoyos/ui/sparkline"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Sparkline",
  group: "Data",
  lead: "Show a short series of readings beside a metric."
}
export default function TrendPage() {
  return (
    <>
      <Section title="Metric history">
        <Preview code={"<Sparkline values={[8, 11, 9, 5, 7, 6]} />"}>
          {[
            { label: "Latency", value: "54 ms", tone: "text-accent", points: [8, 11, 9, 5, 7, 6, 7, 5, 9, 6, 5, 5.4] },
            {
              label: "Throughput",
              value: "82/s",
              tone: "text-valid",
              points: [22, 21, 28, 27, 31, 57, 55, 74, 72, 82]
            },
            { label: "Errors", value: "0", tone: "text-fg-muted", points: [0, 0, 0, 0] }
          ].map((item) => (
            <div key={item.label} className="w-48 rounded-xl bg-panel p-4 shadow-card">
              <p className="text-xs text-fg-muted">{item.label}</p>
              <strong className="text-lg font-medium">{item.value}</strong>
              <Sparkline values={item.points} className={item.tone + " mt-4"} />
            </div>
          ))}
        </Preview>
      </Section>
      <Section title="Colour and fewer than two readings">
        <Preview
          code={"<Sparkline values={signups} color=\"sky\" label=\"Signups, last 12 months\" />\n<Sparkline values={[]} />"}
        >
          <div className="flex w-full max-w-md flex-col gap-4">
            <Sparkline values={[3, 5, 4, 8, 9, 12]} color="sky" label="Signups, last 12 months" />
            <Sparkline values={[]} />
          </div>
        </Preview>
        <Note tone="do">
          Set <code>color</code> to a chart colour, or a text colour through{" "}
          <code>className</code>. With fewer than two values the sparkline keeps its 40px height and draws nothing, so
          callers need no guard.
        </Note>
      </Section>
    </>
  )
}
