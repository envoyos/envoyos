import { appName } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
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
  const { result } = useQuery(screen.operator.list({ ...screen.view, id: "", before: "", page: "usage" }))
  const now = new Date()
  const app = screen.view.app
  const items = screen.rows.filter((row) => !app || !row.app || row.app === app).map((row) => {
    const usage = result._tag === "Success" ? budgetUsage(row, result.value, now) : undefined

    return {
      id: row.id,
      name: budgetScope(row),
      period: row.period,
      limit: row.limit,
      status: row.paused ? "Paused" : row.notifyOnly ? "Notify only" : "Enforced",
      utilization: usage && Number(row.limit) > 0 ? Math.min(100, usage.used / Number(row.limit) * 100) : undefined,
      used: usage ? usd(usage.used) : "—",
      remaining: usage ? usd(usage.remaining) : "—",
      alert: row.notifyAt ? String(row.notifyAt) + "%" : "Off",
      requests: row.requests,
      tokens: row.tokens,
      perRequest: typeof row.perRequest === "number" ? usd(row.perRequest) : undefined
    }
  })
  return (
    <>
      <header className="mx-3 @min-[720px]:mx-[22px] mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-fg-muted">
          {app && (
            <>
              Showing {appName(app)} and shared budgets.{" "}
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
      <Collection {...screen} rows={items} />
    </>
  )
}
