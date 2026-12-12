import { compactCount } from "@envoyos/tide-ui/tide/figure"
import { useMemo, useState } from "react"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { type ActivityMetric, type activityOf, METRICS } from "../model/activity.ts"

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const metrics = Object.keys(METRICS) as Array<ActivityMetric>
const barStyle = (ratio: number) => ({ height: `${ratio * 82}%` })
const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

export function DailyActivity({ rows }: { readonly rows: ReturnType<typeof activityOf> }) {
  const [metric, setMetric] = useState<ActivityMetric>("Displayed")
  const available = useMemo(() => metrics.filter((key) => rows.some((row) => row.metrics.has(key))), [rows])
  const choices = useMemo(() => available.map((key) => [key, METRICS[key]] as const), [available])
  const selected = available.includes(metric) ? metric : available[0]
  const sum = (key: string) => rows.reduce((total, row) => total + (row.metrics.get(key) ?? 0), 0)
  const starts = sum("PlaybackStart")
  const views = sum("VideoView")
  const watch = sum("WatchTime")
  const hasVideo = rows.some((row) => row.metrics.has("VideoView"))
  if (!selected) {
    return (
      <p className="text-sm text-fg-muted">
        Open{" "}
        <a
          className="text-accent hover:underline"
          target="_blank"
          rel="noreferrer"
          href="https://x.com/i/account_analytics"
        >
          X Analytics
        </a>{" "}
        with the extension on to see daily activity.
      </p>
    )
  }
  const points = rows.map((row) => ({ date: date.format(row.day), value: row.metrics.get(selected) }))
  const max = Math.max(1, ...points.map((point) => point.value ?? 0))
  const partial = rows.some((row) => row.metrics.has(selected) && (row.coverage.get(selected) ?? 0) < row.accountCount)
  const reported = points.filter((point) => point.value !== undefined)
  return (
    <section className="relative grid min-w-0 gap-4 rounded-2xl border border-divider bg-bg-2 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold">Daily activity</h2>
          <p className="text-[13px] text-fg-muted">
            Across all posts, UTC. {reported.length} of {rows.length} days reported.{" "}
            {partial && "Some accounts have missing reports."}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <strong className="text-[22px] tabular">{compactCount(sum(selected))}</strong>
          <ChoiceSelect
            label="Daily metric"
            value={selected}
            choices={choices}
            onChange={setMetric}
          />
        </div>
      </header>
      <div>
        <ol aria-label={METRICS[selected]} className="flex h-36 items-end gap-px border-b border-divider sm:gap-1">
          {points.map(({ date: label, value }) => {
            const text = `${label}, ${value?.toLocaleString("en") ?? "no report"}`
            return (
              <li
                key={label}
                title={text}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
              >
                <span className={points.length <= 7 ? "text-[11px] text-fg-muted tabular" : "sr-only"}>
                  {value === undefined ? "–" : compactCount(value)}
                </span>
                <span className="sr-only">{label}</span>
                {value !== undefined && (
                  <span
                    className="w-full max-w-16 rounded-t-sm bg-chart-1"
                    style={barStyle(value / max)}
                  />
                )}
              </li>
            )
          })}
        </ol>
        <div className="mt-2 flex justify-between text-xs text-fg-muted">
          {points.length === 7 ?
            points.map((point) => (
              <span className="flex-1 text-center text-[11px]" key={point.date}>{point.date}</span>
            )) :
            [0, Math.floor(points.length / 2), points.length - 1].map((index) => (
              <span key={index}>{points[index]?.date}</span>
            ))}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-divider pt-4 sm:grid-cols-4 lg:grid-cols-5">
        {available.filter((key) => !["VideoView", "PlaybackStart", "PlaybackComplete"].includes(key)).map((key) => (
          <div key={key}>
            <dt className="text-[13px] text-fg-muted">{METRICS[key]}</dt>
            <dd className="text-lg font-semibold tabular">{compactCount(sum(key))}</dd>
          </div>
        ))}
      </dl>
      {hasVideo && (
        <details className="border-t border-divider pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Video performance</summary>
          <p className="mt-2 text-[13px] text-fg-muted">
            Average watch time and completion rate use playback starts. Watch time is in minutes and seconds or hours.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries({
              "Views": compactCount(views),
              "Watch time": watch < 3600000 ? duration(watch) : `${(watch / 3600000).toFixed(1)} h`,
              "Avg. watch time": starts ? duration(watch / starts) : "–",
              "Completion rate": starts ? `${(100 * sum("PlaybackComplete") / starts).toFixed(1)}%` : "–"
            }).map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-fg-muted">{label}</dt>
                <dd className="text-xl font-semibold tabular">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid gap-2">
            {["Start", "25", "50", "75", "Complete"].map((stage) => (
              <div className="flex min-w-0 flex-wrap items-center gap-3 text-[13px]" key={stage}>
                <span className="w-16">{Number(stage) ? stage + "%" : stage}</span>
                <progress
                  className="h-2 min-w-0 flex-1 accent-accent"
                  max={starts || 1}
                  value={sum("Playback" + stage)}
                />
                <span className="w-12 text-end tabular">{compactCount(sum("Playback" + stage))}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  )
}
