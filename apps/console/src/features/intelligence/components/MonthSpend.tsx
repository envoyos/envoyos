/**
 * What the month cost so far, next to its limit.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { utcDayAtom } from "../atoms/usage.ts"
import { dimensions } from "../model/spend.ts"
import { type CostLine, monthSpend, type UsageFilter } from "../model/usage.ts"

/**
 * The month's spend, the monthly budget that covers the same thing and where the month will end at this pace.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MonthSpend({ rows, filters }: { rows: ReadonlyArray<CostLine>; filters: UsageFilter }) {
  const { href } = useScreen()
  const format = useFormat()
  const today = useAtomValue(utcDayAtom)
  const budgets = useAtomValue(budgetsAtom)

  const { spent, forecast } = monthSpend(rows, today)
  const budget = AsyncResult.isSuccess(budgets)
    ? budgets.value.find(({ config }) =>
      config.period === "month" && !config.paused &&
      dimensions.every((key) => (config[key] ?? "") === (filters[key] ?? ""))
    )
    : undefined
  const limit = budget?.config.limit
  const percent = limit ? Math.min(100, spent / limit * 100) : 0
  const over = limit !== undefined && forecast !== undefined && forecast > limit
  const tone = percent >= 100 ? "bg-danger" : over || budget?.usage.warning ? "bg-warning" : "bg-accent"

  return (
    <section
      aria-label="This month"
      className="panel-surface grid gap-4 rounded-xl bg-panel p-4 shadow-card @min-[640px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] @min-[640px]:items-center @min-[640px]:gap-8"
    >
      <div className="grid gap-0.5">
        <h2 className="text-xs text-fg-muted">Spent this month</h2>
        <strong
          className="text-[28px] leading-9 font-medium tracking-tight text-ink tabular-nums"
          title={format.money(spent, { exact: true })}
        >
          {format.money(spent)}
        </strong>
      </div>
      <div className="grid gap-2 text-xs text-fg-muted tabular-nums">
        {limit !== undefined && (
          <div
            role="meter"
            aria-label="Monthly limit used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            className="h-2 overflow-hidden rounded-full bg-field-2"
          >
            <div className={"h-full rounded-full " + tone} style={{ width: percent + "%" }} />
          </div>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span>
            {limit !== undefined
              ? format.money(Math.max(0, limit - spent)) + " left of " + format.money(limit)
              : AsyncResult.isSuccess(budgets)
              ? "No monthly limit"
              : ""}
            {AsyncResult.isSuccess(budgets) && (
              <a
                className="focus-ring ml-2 rounded-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
                href={href("budgets")}
              >
                {limit === undefined ? "Set one" : "Change"}
              </a>
            )}
          </span>
          {forecast !== undefined && (
            <span className={over ? "text-warning-fg" : undefined} title="From this month’s finished days">
              About {format.money(forecast)} by the end of the month
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
