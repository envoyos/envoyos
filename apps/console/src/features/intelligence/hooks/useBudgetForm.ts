/**
 * The form behind the budget dialog.
 * @stability unstable
 * @since 0.0.1
 */
import type { Budget } from "@envoyos/protocol/ai/Budgets"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useMemo } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { budgetsAtom, saveBudget } from "../atoms/budgets.ts"
import { budgetForm, type BudgetFormValues } from "../model/budgetForm.ts"
import { samePolicy } from "../model/spend.ts"

/**
 * Hold a budget's values and save them. A new budget covers everything for a month until the owner narrows it. `done`
 * runs after a save.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useBudgetForm({ initial, done }: { initial: typeof Budget.Type | undefined; done: () => void }) {
  const { view, notify } = useScreen()
  const budgets = Option.getOrElse(AsyncResult.value(useAtomValue(budgetsAtom)), () => [])
  const save = useWrite(saveBudget)

  // The server keys a budget by what it covers, so only a new one can collide with another.
  const schema = useMemo(
    () => budgetForm(initial ? undefined : (row) => budgets.some(({ config }) => samePolicy(config, row))),
    [initial, budgets]
  )
  const defaultValues: typeof BudgetFormValues.Encoded = initial
    ? Schema.encodeSync(schema)(initial)
    : {
      app: view.app ?? "",
      agent: "",
      provider: "",
      role: "",
      model: "",
      period: "month",
      limit: "",
      notifyOnly: false,
      paused: false,
      requests: "",
      tokens: "",
      notifyAt: "80",
      perRequest: ""
    }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Budget saved")
        done()
      })
  })

  return { form, save }
}

/**
 * The budget form, for the parts of the dialog that draw its fields.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BudgetForm = ReturnType<typeof useBudgetForm>["form"]
