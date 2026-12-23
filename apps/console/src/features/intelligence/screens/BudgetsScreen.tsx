/**
 * AI budgets with their balance in the current window.
 * @stability unstable
 * @since 0.0.1
 */
import type { BudgetStatus } from "@envoyos/protocol/AIBudgets"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, LayoutGridIcon, PlusIcon } from "@envoyos/ui/icons"
import { Table } from "@envoyos/ui/table"
import { useMemo, useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { BudgetActions } from "../components/BudgetActions.tsx"
import { BudgetCardsSkeleton } from "../components/BudgetCardsSkeleton.tsx"
import { BudgetDialog } from "../components/BudgetDialog.tsx"
import { budgetList } from "../model/listings.ts"
import { budgetScope } from "../model/spend.ts"

const columns =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 px-3 @min-[800px]:grid-cols-[minmax(0,2.4fr)_1fr_1.15fr_2.5fr_1.15fr_1fr_1.5rem] @min-[960px]:gap-x-4"

/**
 * List budgets with their balance in the current window, and create, edit or remove them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetsScreen() {
  const [open, setOpen] = useState(false)

  return (
    <div className="w-full pt-2 pb-16">
      <QueryState atom={budgetsAtom} name="budgets" pending={<BudgetCardsSkeleton />}>
        {(budgets) => <BudgetTable budgets={budgets} create={() => setOpen(true)} />}
      </QueryState>
      {open && <BudgetDialog close={() => setOpen(false)} />}
    </div>
  )
}

function BudgetTable({ budgets, create }: { budgets: ReadonlyArray<typeof BudgetStatus.Type>; create: () => void }) {
  const screen = useScreen()
  const format = useFormat()
  // Budget windows reset at midnight UTC, so the reset column shows the UTC day.
  const utc = useMemo(() => makeFormat({ ...format.settings, timeZone: "UTC" }), [format.settings])
  const [expanded, setExpanded] = useState<string>()
  const { applications } = useInstalledApps()

  // App names load separately. Until they do, a row names its app by the ID it was saved with.
  const names = new Map(
    applications._tag === "Success"
      ? applications.value.map(serviceApp).filter((item) => item.installation).map((item) => [item.id, item.name])
      : []
  )

  const app = screen.view.app
  const policies = budgets.filter(({ config }) => !app || !config.app || config.app === app)
  const items = policies.map((policy) => {
    const { config, usage } = policy
    const blocked = usage.remaining <= 0 || config.tokens !== undefined && usage.tokens >= config.tokens ||
      config.requests !== undefined && usage.requests >= config.requests
    const resetTime = format.dateTime(usage.resetsAt)

    return {
      id: policy.id,
      policy,
      name: budgetScope(config, config.app && (names.get(config.app) ?? appName(config.app))),
      period: config.period,
      limit: config.limit,
      status: config.paused
        ? "Paused"
        : config.notifyOnly
        ? "Notify only"
        : blocked
        ? "Limit reached"
        : usage.warning
        ? "Near limit"
        : "Enforced",
      usage,
      held: format.money(usage.held, { exact: true }),
      resetTime,
      spent: usage.settled + usage.held,
      utilization: config.limit > 0 ? Math.min(100, (usage.settled + usage.held) / config.limit * 100) : undefined,
      used: format.money(usage.settled + usage.held, { exact: true }),
      remaining: format.money(usage.remaining, { exact: true }),
      alert: config.notifyAt ? format.percent(config.notifyAt / 100) : "Off",
      requests: config.requests === undefined
        ? undefined
        : format.number(usage.requests) + " of " + format.number(config.requests),
      tokens: config.tokens === undefined
        ? undefined
        : format.number(usage.tokens) + " of " + format.number(config.tokens),
      perRequest: config.perRequest === undefined ? undefined : format.money(config.perRequest, { exact: true })
    }
  })

  const byId = new Map(items.map((item) => [String(item.id), item]))

  return (
    <>
      {app && (
        <div className="flex items-center gap-3 px-3 pb-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
          {names.get(app) ?? appName(app)} and shared budgets
          <a href={screen.href("budgets")} className="text-accent hover:underline">Show all</a>
        </div>
      )}
      <Collection
        listing={budgetList}
        rows={items}
        toolbar={
          <Button size="sm" onClick={create}>
            <PlusIcon />New budget
          </Button>
        }
      >
        {(records) => (
          // Each budget is a row of a responsive grid that expands in place, so only the kit's table card is shared.
          <Table
            containerClassName="mx-3 w-auto @min-[720px]:mx-[22px]"
            aria-label="Budgets"
            // Block display drops table semantics in Safari, so the roles restore them for screen readers.
            role="table"
            className="block text-left text-xs tabular-nums"
          >
            <thead role="rowgroup" className="hidden bg-panel/50 text-fg-muted @min-[800px]:block">
              <tr role="row" className={columns + " py-2 [&_th]:font-medium"}>
                <th role="columnheader" className="pl-6">Budget</th>
                <th role="columnheader">Period</th>
                <th role="columnheader">Status</th>
                <th role="columnheader">Used</th>
                <th role="columnheader" className="text-right">Available</th>
                <th role="columnheader" className="text-right">Reset (UTC)</th>
                <th role="columnheader" className="sr-only">Actions</th>
              </tr>
            </thead>
            {records.map((row) => {
              const item = byId.get(String(row.id))
              if (!item) return null

              const id = String(item.id)
              const show = expanded === id
              const usage = item.usage
              const percent = item.utilization ?? (item.spent ? 100 : 0)
              const reserved = item.spent ? percent * usage.held / item.spent : 0
              const reset = utc.date(usage.resetsAt)

              return (
                <tbody role="rowgroup" key={id} className="block border-hairline [&+tbody]:border-t">
                  <tr role="row" className={columns + " py-3"}>
                    <th role="rowheader" scope="row" className="min-w-0 font-normal">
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
                        {item.policy.config.app
                          ? <AppMark app={item.policy.config.app} />
                          : <LayoutGridIcon size={16} className="shrink-0 text-icon" />}
                        <span className="min-w-0 wrap-anywhere">{item.name}</span>
                      </button>
                    </th>
                    <td
                      role="cell"
                      className="col-start-1 row-start-2 text-fg-muted @min-[800px]:col-auto @min-[800px]:row-auto"
                    >
                      {item.period === "month" ? "Monthly" : item.period === "week" ? "Weekly" : "Daily"}
                    </td>
                    <td
                      role="cell"
                      className={item.status === "Limit reached"
                        ? "text-danger"
                        : item.status === "Near limit"
                        ? "text-warning-fg"
                        : "text-fg-muted"}
                    >
                      {item.status}
                    </td>
                    <td role="cell" className="col-span-full grid min-w-0 gap-1.5 @min-[800px]:col-span-1">
                      <div className="flex flex-wrap items-baseline gap-x-1">
                        <span className="text-[13px] font-medium" title={item.used}>
                          {format.money(item.spent)}
                        </span>
                        <span className="text-fg-muted">of {format.money(Number(item.limit), { exact: true })}</span>
                        <span className="ml-auto text-fg-muted">{format.percent(percent / 100)}</span>
                      </div>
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
                    </td>
                    <td
                      role="cell"
                      className="col-span-full text-[13px] font-medium @min-[800px]:col-span-1 @min-[800px]:text-right"
                      title={item.remaining}
                    >
                      {format.money(usage.remaining)}
                      <span className="text-xs font-normal text-fg-muted @min-[800px]:hidden"> available</span>
                    </td>
                    <td
                      role="cell"
                      className="col-span-2 col-start-2 row-start-2 text-right text-fg-muted @min-[800px]:col-auto @min-[800px]:row-auto"
                      title={item.resetTime}
                    >
                      <span className="@min-[800px]:hidden">Resets </span>
                      {reset}
                      <span className="@min-[800px]:hidden"> UTC</span>
                    </td>
                    <td role="cell" className="col-start-3 row-start-1 justify-self-end @min-[800px]:col-start-7">
                      <BudgetActions budget={item.policy} label={item.name} />
                    </td>
                  </tr>
                  {show && (
                    <tr role="row" className="block">
                      <td role="cell" colSpan={7} className="block">
                        <dl className="grid grid-cols-2 gap-4 border-t border-hairline bg-panel/40 p-4 @min-[720px]:grid-cols-4">
                          {[
                            ["Spent", format.money(usage.settled, { exact: true })],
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
          </Table>
        )}
      </Collection>
    </>
  )
}
