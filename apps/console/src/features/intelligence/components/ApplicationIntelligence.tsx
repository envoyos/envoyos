import { useQuery } from "@envoyos/react/Requests"
import { Schema } from "effect"

import { useScreen } from "../../../hooks/useScreen.ts"
import { budgetScope, budgetUsage, usd } from "../model/spend.ts"
import { UsageChart } from "./UsageChart.tsx"

const role = Schema.Struct({ app: Schema.String, role: Schema.String })

/**
 * Shared budgets include usage by every matching application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationIntelligence({ app }: { app: string }) {
  const { operator, view, href } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: models } = useQuery(operator.list({ ...list, page: "models" }))
  const { result: usage } = useQuery(operator.list({ ...list, page: "usage" }))
  const { result: budgets } = useQuery(operator.list({ ...list, page: "budgets" }))
  const assignments = models._tag === "Success" ?
    models.value.flatMap((profile) =>
      Array.isArray(profile.roles)
        ? profile.roles.filter(Schema.is(role)).filter((item) => item.app === app).map((item) => ({
          role: item.role,
          profile
        }))
        : []
    ) :
    []
  const policies = budgets._tag === "Success" ? budgets.value.filter((row) => !row.app || row.app === app) : []
  const now = new Date()
  const query = "&app=" + encodeURIComponent(app)
  return (
    <>
      <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
        <header className="flex items-center justify-between">
          <h3 className="font-medium">Model roles</h3>
          <a href={href("ai-access") + query} className="text-xs text-accent hover:underline">Manage access</a>
        </header>
        {models._tag !== "Success" ?
          <p>{models._tag === "Failure" ? "Models unavailable." : "Loading models…"}</p>
          : assignments.length === 0 ?
          <p className="text-fg-muted">No model roles assigned.</p>
          : assignments.map(({ role, profile }) => (
            <div key={role} className="flex flex-wrap items-center justify-between gap-2">
              <span>{role}</span>
              <span className="text-xs text-fg-muted">
                {String(profile.name)} · {String(profile.model)}
                {!profile.enabled ? " · Disabled" : ""}
              </span>
            </div>
          ))}
      </section>
      <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
        <header className="flex items-center justify-between">
          <h3 className="font-medium">Budgets</h3>
          <a href={href("budgets") + query} className="text-xs text-accent hover:underline">Manage budgets</a>
        </header>
        {budgets._tag !== "Success" ?
          <p>{budgets._tag === "Failure" ? "Budgets unavailable." : "Loading budgets…"}</p>
          : policies.length === 0 ?
          <p className="text-fg-muted">No budgets configured.</p>
          : policies.map((row) => {
            const spent = budgetUsage(row, operator.preview && usage._tag === "Success" ? usage.value : [], now)
            return (
              <div key={String(row.id)} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {[
                    budgetScope(row),
                    row.paused ? "Paused" : row.notifyOnly ? "Notify only" : ""
                  ].filter(Boolean).join(" · ")}
                </span>
                <span className="text-xs text-fg-muted tabular-nums">
                  {spent ? usd(spent.used) + " of " : ""}
                  {usd(Number(row.limit))} / {String(row.period)}
                </span>
              </div>
            )
          })}
      </section>
      {usage._tag === "Success"
        ? <UsageChart rows={usage.value.filter((row) => row.app === app)} />
        : <p>{usage._tag === "Failure" ? "Usage unavailable." : "Loading usage…"}</p>}
      <a href={href("usage") + query} className="justify-self-end text-xs text-accent hover:underline">
        View usage breakdown
      </a>
    </>
  )
}
