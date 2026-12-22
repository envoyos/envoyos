/**
 * Charts example: metric tiles with a sparkline, colored by whether each change is an improvement.
 * @stability unstable
 * @since 0.0.1
 */
import { LogOutIcon, MousePointerClickIcon, UserPlusIcon, UsersIcon } from "@envoyos/ui/icons"
import { Sparkline } from "@envoyos/ui/sparkline"

const METRICS = [
  {
    title: "Visitors",
    Icon: UsersIcon,
    value: "44.9K",
    change: 0.091,
    betterWhen: "higher",
    color: "accent",
    values: [18.2, 21.4, 19.8, 24.9, 28.3, 26.7, 31.5, 34.8, 33.1, 38.6, 41.2, 44.9]
  },
  {
    title: "Signups",
    Icon: UserPlusIcon,
    value: "1,720",
    change: 0.082,
    betterWhen: "higher",
    color: "sky",
    values: [640, 720, 690, 910, 1_040, 980, 1_210, 1_330, 1_280, 1_470, 1_590, 1_720]
  },
  {
    title: "Conversion",
    Icon: MousePointerClickIcon,
    value: "3.8%",
    change: 0.001,
    betterWhen: "higher",
    color: "leaf",
    values: [3.5, 3.4, 3.5, 3.7, 3.7, 3.7, 3.8, 3.8, 3.9, 3.8, 3.9, 3.8]
  },
  {
    title: "Bounce rate",
    Icon: LogOutIcon,
    value: "41%",
    change: -0.023,
    betterWhen: "lower",
    color: "ember",
    values: [48, 47, 49, 46, 45, 46, 44, 43, 44, 42, 42, 41]
  }
] as const

const formatChange = new Intl.NumberFormat("en", {
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

// A falling bounce rate is good news, so the color follows the metric's direction, not the sign alone.
const changeClass = (change: number, betterWhen: "higher" | "lower") => {
  if (change === 0) return "text-fg-muted"

  const improved = betterWhen === "higher" ? change > 0 : change < 0

  return improved ? "text-valid-fg" : "text-danger-fg"
}

/**
 * Metric tiles with a sparkline, colored by whether each change is an improvement.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sparklines() {
  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {METRICS.map((metric) => (
        <div key={metric.title} className="flex flex-col gap-3 rounded-xl bg-bg p-4 shadow-card">
          <span className="flex items-center gap-2 text-[13px] font-medium text-fg-muted">
            <metric.Icon aria-hidden="true" className="size-4 text-icon" />
            {metric.title}
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-semibold tracking-[-0.03em] whitespace-nowrap text-ink tabular">
              {metric.value}
            </span>
            <span className={`text-[13px] font-semibold ${changeClass(metric.change, metric.betterWhen)}`}>
              {formatChange.format(metric.change)}
            </span>
          </div>
          <Sparkline values={metric.values} color={metric.color} label={`${metric.title}, last 12 months`} />
        </div>
      ))}
    </div>
  )
}
