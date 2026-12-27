/**
 * AI spending limits and what is left of each.
 * @stability unstable
 * @since 0.0.1
 */
import { appName } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { IllustrationBilling } from "@envoyos/ui/illustrations/lifecycle"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { agentsAtom } from "../atoms/agents.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { BudgetActions } from "../components/BudgetActions.tsx"
import { BudgetDialog } from "../components/BudgetDialog.tsx"
import { budgetList, budgetRow } from "../model/budgetListing.tsx"

/**
 * List budgets with what is spent and left, and create, change or remove them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetsScreen() {
  const { view, href } = useScreen()
  const [creating, create] = useState(false)
  const { applications } = useInstalledApps()
  const agents = useAtomValue(agentsAtom)

  // App and agent names load separately. Until they do, a row names them by their ID.
  const names = new Map([
    ...applications._tag === "Success"
      ? applications.value.map(serviceApp).map((item) => [item.id, item.name] as const)
      : [],
    ...AsyncResult.isSuccess(agents) ? agents.value.map((agent) => [String(agent.id), agent.name] as const) : []
  ])
  const nameOf = (id: string) => names.get(id) ?? appName(id)

  const add = (
    <Button size="sm" onClick={() => create(true)}>
      <PlusIcon size={14} />New budget
    </Button>
  )

  return (
    <>
      <QueryState atom={budgetsAtom} name="budgets" pending={<CollectionSkeleton />}>
        {(budgets) => {
          const { app } = view
          const shown = budgets.filter(({ config }) => !app || !config.app || config.app === app)
          const byId = new Map(shown.map((policy) => [String(policy.id), policy]))

          if (!shown.length) {
            return (
              <EmptyState
                illustration={<IllustrationBilling />}
                title="Set a monthly limit"
                body="AI requests stop when it is used up, so a bill never surprises you."
                actions={add}
              />
            )
          }

          return (
            <>
              {app && (
                <p className="flex items-center gap-3 px-3 pt-3 text-xs text-fg-muted @min-[720px]:px-[22px]">
                  Budgets that cover {nameOf(app)}
                  <a
                    href={href("budgets")}
                    className="focus-ring rounded-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
                  >
                    Show all
                  </a>
                </p>
              )}
              <Collection
                toolbar={add}
                listing={{
                  ...budgetList,
                  actions: (row) => {
                    const policy = byId.get(row.id)

                    return policy && <BudgetActions budget={policy} label={row.name} />
                  }
                }}
                rows={shown.map((policy) => budgetRow(policy, nameOf))}
              />
            </>
          )
        }}
      </QueryState>
      {creating && <BudgetDialog close={() => create(false)} />}
    </>
  )
}
