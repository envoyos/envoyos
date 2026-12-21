import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ChevronRightIcon, LayoutGridIcon, PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { BudgetCardsSkeleton } from "../components/BudgetCardsSkeleton.tsx"
import { BudgetDialog } from "../components/BudgetDialog.tsx"
import { RowActions } from "../components/RowActions.tsx"
import { budgetScope, budgetUsage, spendSummary, usd } from "../model/spend.ts"

const columns =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 px-3 @min-[800px]:grid-cols-[minmax(0,2.4fr)_1fr_1.15fr_2.5fr_1.15fr_1fr_1.5rem] @min-[960px]:gap-x-4"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetsScreen() {
  const screen = useScreen()
  const [expanded, setExpanded] = useState<string>()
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
  const policies = screen.rows.filter((row) => !app || !row.app || row.app === app)
  const items = policies.map((row) => {
    const usage = budgetUsage(row, screen.operator.preview && result._tag === "Success" ? result.value : [], now)
    const blocked = !!usage &&
      (usage.remaining <= 0 || usage.tokens >= Number(row.tokens) || usage.requests >= Number(row.requests))

    return {
      id: row.id,
      name: budgetScope({
        ...row,
        app: typeof row.app === "string" ? names.get(row.app) ?? appName(row.app) : undefined
      }),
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
  const pending = items.length > 0 &&
    (screen.operator.preview && result._tag === "Initial" ||
      applications._tag === "Initial" && screen.rows.some((row) => row.app))
  const byId = new Map(items.map((item, index) => [item.id, { ...item, policy: policies[index]! }]))

  if (pending) return <BudgetCardsSkeleton count={items.length} />

  return (
    <div className="w-full pt-2 pb-16">
      {app && (
        <div className="flex items-center gap-3 px-3 pb-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
          {names.get(app) ?? appName(app)} and shared budgets
          <a href={screen.href("budgets")} className="text-accent hover:underline">Show all</a>
        </div>
      )}
      {result._tag === "Failure" && <p role="alert" className="px-3 text-warning-fg">Usage unavailable.</p>}
      <Collection
        {...screen}
        rows={items}
        toolbar={
          <Button size="sm" onClick={() => setOpen(true)}>
            <PlusIcon />New budget
          </Button>
        }
      >
        {(records) => (
          <div className="mx-3 overflow-hidden rounded-xl border border-hairline @min-[720px]:mx-[22px]">
            <table aria-label="Budgets" className="block w-full text-left text-xs tabular-nums">
              <thead className="hidden bg-panel/50 text-fg-muted @min-[800px]:block">
                <tr className={columns + " py-2 [&_th]:font-medium"}>
                  <th className="pl-6">Budget</th>
                  <th>Period</th>
                  <th>Status</th>
                  <th>Used</th>
                  <th className="text-right">Available</th>
                  <th className="text-right">Reset (UTC)</th>
                  <th className="sr-only">Actions</th>
                </tr>
              </thead>
              {records.map((row) => {
                const item = byId.get(row.id)!
                const id = String(item.id)
                const show = expanded === id
                const usage = item.usage
                const percent = item.utilization ?? (usage?.used ? 100 : 0)
                const reserved = usage?.used ? percent * usage.held / usage.used : 0
                const reset = usage && new Date(usage.resetsAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC"
                })

                return (
                  <tbody key={id} className="block border-hairline [&+tbody]:border-t">
                    <tr className={columns + " py-3"}>
                      <th scope="row" className="min-w-0 font-normal">
                        <button
                          type="button"
                          aria-expanded={show}
                          onClick={() => setExpanded(show ? undefined : id)}
                          className="focus-ring flex min-h-7 w-full items-center gap-2 rounded-md text-left text-[13px] font-medium hover:bg-hover"
                        >
                          <ChevronRightIcon
                            size={16}
                            className={show ? "shrink-0 rotate-90 text-icon" : "shrink-0 text-icon-muted"}
                          />
                          {typeof item.policy.app === "string"
                            ? <AppMark app={item.policy.app} />
                            : <LayoutGridIcon size={16} className="shrink-0 text-icon" />}
                          <span className="min-w-0 wrap-anywhere">{item.name}</span>
                        </button>
                      </th>
                      <td className="col-start-1 row-start-2 text-fg-muted @min-[800px]:col-auto @min-[800px]:row-auto">
                        {item.period === "month" ? "Monthly" : item.period === "week" ? "Weekly" : "Daily"}
                      </td>
                      <td
                        className={item.status === "Limit reached"
                          ? "text-danger"
                          : item.status === "Near limit"
                          ? "text-warning-fg"
                          : "text-fg-muted"}
                      >
                        {item.status}
                      </td>
                      <td className="col-span-full grid min-w-0 gap-1.5 @min-[800px]:col-span-1">
                        <div className="flex flex-wrap items-baseline gap-x-1">
                          <span className="text-[13px] font-medium" title={item.used}>
                            {usage ? spendSummary(usage.used) : "Unavailable"}
                          </span>
                          <span className="text-fg-muted">of {usd(Number(item.limit))}</span>
                          {usage && <span className="ml-auto text-fg-muted">{Number(percent.toFixed(1))}%</span>}
                        </div>
                        {usage && (
                          <div
                            role="meter"
                            aria-label="Budget used"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={percent}
                            className="flex h-1.5 overflow-hidden rounded-full bg-field-2"
                          >
                            <span
                              className={item.status === "Limit reached"
                                ? "bg-danger"
                                : usage.warning
                                ? "bg-warning"
                                : "bg-accent"}
                              style={{ width: percent - reserved + "%" }}
                            />
                            <span className="bg-sky" style={{ width: reserved + "%" }} />
                          </div>
                        )}
                      </td>
                      <td
                        className="col-span-full text-[13px] font-medium @min-[800px]:col-span-1 @min-[800px]:text-right"
                        title={item.remaining}
                      >
                        {usage ? spendSummary(usage.remaining) : "—"}
                        <span className="text-xs font-normal text-fg-muted @min-[800px]:hidden"> available</span>
                      </td>
                      <td
                        className="col-span-2 col-start-2 row-start-2 text-right text-fg-muted @min-[800px]:col-auto @min-[800px]:row-auto"
                        title={item.resetTime}
                      >
                        {reset
                          ? (
                            <>
                              <span className="@min-[800px]:hidden">Resets </span>
                              {reset}
                              <span className="@min-[800px]:hidden"> UTC</span>
                            </>
                          )
                          : "—"}
                      </td>
                      <td className="col-start-3 row-start-1 justify-self-end @min-[800px]:col-start-7">
                        <RowActions row={row} />
                      </td>
                    </tr>
                    {show && (
                      <tr className="block">
                        <td colSpan={7} className="block">
                          <dl className="grid grid-cols-2 gap-4 border-t border-hairline bg-panel/40 p-4 @min-[720px]:grid-cols-4">
                            {[
                              ["Spent", usage && usd(usage.settled)],
                              ["Reserved", item.held],
                              ["Available", item.remaining],
                              ["Next reset", item.resetTime],
                              ["Alert", item.alert === "Off" ? undefined : item.alert],
                              ["Requests", item.requests],
                              ["Tokens", item.tokens],
                              ["Per request", item.perRequest]
                            ].map(([key, value]) =>
                              value != null && (
                                <div key={String(key)} className="grid content-start gap-1">
                                  <dt className="text-fg-muted">{String(key)}</dt>
                                  <dd className="wrap-anywhere">{String(value)}</dd>
                                </div>
                              )
                            )}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </tbody>
                )
              })}
            </table>
          </div>
        )}
      </Collection>
      {open && <BudgetDialog close={() => setOpen(false)} />}
    </div>
  )
}
