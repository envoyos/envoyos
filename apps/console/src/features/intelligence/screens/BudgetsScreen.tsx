import { appName } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { BudgetDialog } from "../components/BudgetDialog.tsx"
import { budgetScope, budgetUsage, usd } from "../model/spend.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetsScreen() {
  const screen = useScreen()
  const [open, setOpen] = useState(false)
  const { result } = useQuery(
    screen.operator.list({ ...screen.view, id: "", before: "", page: screen.operator.preview ? "usage" : "budgets" })
  )
  const { result: applications } = useQuery(
    screen.operator.list({ ...screen.view, id: "", before: "", page: "applications" })
  )
  const names = new Map(
    applications._tag === "Success"
      ? applications.value.map(serviceApp).filter((item) => item.installation).map((item) => [item.id, item.name])
      : []
  )
  const now = new Date()
  const app = screen.view.app
  const items = screen.rows.filter((row) => !app || !row.app || row.app === app).map((row) => {
    const usage = budgetUsage(row, screen.operator.preview && result._tag === "Success" ? result.value : [], now)
    const blocked = !!usage &&
      (usage.remaining <= 0 || usage.tokens >= Number(row.tokens) || usage.requests >= Number(row.requests))

    return {
      id: row.id,
      name: budgetScope({ ...row, app: names.get(String(row.app)) ?? row.app }),
      period: row.period,
      limit: row.limit,
      status: row.paused
        ? "Paused"
        : row.notifyOnly
        ? "Notify only"
        : blocked
        ? "Limit reached"
        : usage?.warning
        ? "Near limit"
        : "Enforced",
      usage,
      held: usage ? usd(usage.held) : "—",
      resetTime: usage
        ? new Date(usage.resetsAt).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short"
        })
        : "—",
      utilization: usage && Number(row.limit) > 0 ? Math.min(100, usage.used / Number(row.limit) * 100) : undefined,
      used: usage ? usd(usage.used) : "—",
      remaining: usage ? usd(usage.remaining) : "—",
      alert: row.notifyAt ? String(row.notifyAt) + "%" : "Off",
      requests: usage && typeof row.requests === "number"
        ? usage.requests.toLocaleString() + " / " + row.requests.toLocaleString()
        : row.requests,
      tokens: usage && typeof row.tokens === "number"
        ? usage.tokens.toLocaleString() + " / " + row.tokens.toLocaleString()
        : row.tokens,
      perRequest: typeof row.perRequest === "number" ? usd(row.perRequest) : undefined
    }
  })
  const focus = items.filter((item) => item.usage).sort((a, b) => (b.utilization ?? 0) - (a.utilization ?? 0)).slice(
    0,
    3
  )

  return (
    <>
      <header className="mx-3 @min-[720px]:mx-[22px] mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-fg-muted">
          {app && (
            <>
              Showing {names.get(app) ?? appName(app)} and shared budgets.{" "}
              <a href={screen.href("budgets")} className="underline">Show all</a>
              {" "}
            </>
          )}
          {result._tag === "Failure"
            ? "Usage unavailable."
            : "Usage includes reserved funds. All periods reset in UTC."}
        </p>
        <Button size="sm" onClick={() => setOpen(true)}>
          <PlusIcon size={14} />New budget
        </Button>
      </header>
      {open && <BudgetDialog close={() => setOpen(false)} />}
      <div className="mx-3 @min-[720px]:mx-[22px] mt-4 grid grid-cols-1 gap-3 @2xl:grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] empty:hidden">
        {focus.map((item) => {
          const usage = item.usage!
          const reset = new Date(usage.resetsAt)
          const heldShare = usage.used ? usage.held / usage.used : 0
          const width = item.utilization ?? (usage.used ? 100 : 0)
          return (
            <section key={String(item.id)} className="min-w-0 rounded-lg border border-hairline p-4 text-xs">
              <h2 className="flex justify-between gap-2 font-medium">
                <span className="truncate">{item.name}</span>
                <span className="text-fg-muted">
                  {item.period === "month" ? "Monthly" : item.period === "week" ? "Weekly" : "Daily"}
                </span>
              </h2>
              <p className="mt-4 tabular-nums text-fg-muted">
                <strong className="mr-1 text-xl font-medium tracking-tight text-fg">{usd(usage.settled)}</strong>
                spent of {usd(Number(item.limit))}
              </p>
              <div className="my-3 flex h-1.5 overflow-hidden rounded-full bg-field">
                <span
                  className={usage.warning ? "bg-warning" : "bg-accent"}
                  style={{ width: width * (1 - heldShare) + "%" }}
                />
                <span className="bg-sky" style={{ width: width * heldShare + "%" }} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-fg-muted">
                <span>
                  Available <span className="block text-fg tabular-nums">{item.remaining}</span>
                </span>
                <span>
                  Reserved <span className="block text-fg tabular-nums">{item.held}</span>
                </span>
              </div>
              <p className="mt-3 border-t border-hairline pt-3 text-fg-muted">
                Resets {item.resetTime} ·{" "}
                {reset.toLocaleString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })} 00:00 UTC
              </p>
              {usage.unresolved > 0 && (
                <a href={screen.href("usage")} className="mt-1 block text-warning-fg hover:underline">
                  {usage.unresolved} pending reconciliation
                </a>
              )}
            </section>
          )
        })}
      </div>
      <Collection {...screen} rows={items} />
    </>
  )
}
