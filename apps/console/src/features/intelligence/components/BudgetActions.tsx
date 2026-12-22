/**
 * The row menu for one budget: edit it or remove it.
 * @stability unstable
 * @since 0.0.1
 */
import type { BudgetStatus } from "@envoyos/protocol/AIBudgets"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { removeBudget } from "../atoms/budgets.ts"
import { BudgetDialog } from "./BudgetDialog.tsx"

type Budget = typeof BudgetStatus.Type

function RemoveBudget({ budget, close }: { budget: Budget; close: () => void }) {
  const { notify } = useScreen()
  const remove = useWrite(removeBudget(budget.id))

  return (
    <Confirm
      title="Remove budget?"
      action="Remove budget"
      danger
      pending={remove.pending}
      failure={remove.failure ? failureMessage(remove.result) ?? "Couldn’t remove the budget. Try again." : undefined}
      onCancel={close}
      onConfirm={() =>
        void remove.submit().then((exit) => {
          if (Exit.isFailure(exit)) return

          notify("Budget removed")
          close()
        })}
    >
      <p>Removing this {budget.config.period} limit allows spending up to any other applicable limits.</p>
    </Confirm>
  )
}

/**
 * Edit or remove one budget.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetActions({ budget, label }: { budget: Budget; label: string }) {
  const [open, setOpen] = useState<"edit" | "remove">()

  const close = () => setOpen(undefined)

  return (
    <>
      <RowMenu label={label}>
        <DropdownMenuItem onSelect={() => setOpen("edit")}>Edit budget</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setOpen("remove")}>Remove budget</DropdownMenuItem>
      </RowMenu>
      {open === "edit" && <BudgetDialog initial={budget.config} close={close} />}
      {open === "remove" && <RemoveBudget budget={budget} close={close} />}
    </>
  )
}
