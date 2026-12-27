/**
 * The form behind a delivery rule and the quiet hours, which are part of the default rule.
 * @stability unstable
 * @since 0.0.1
 */
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useMemo } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { saveRule, scopeKey } from "../atoms/delivery.ts"
import { deliveryRuleForm, deliveryRuleValues, newRuleValues, type Preference } from "../model/deliveryRuleForm.ts"

/**
 * Edits `initial`, or a new rule. With `quiet` the rule starts with quiet hours on. A new rule may not repeat the
 * scope of one in `existing`. `close` runs once the server saved it.
 * @internal
 */
export function useDeliveryRule({ initial, quiet, existing, receipt, close }: {
  initial: Preference | undefined
  quiet: boolean
  existing?: ReadonlyArray<Preference> | undefined
  receipt: string
  close: () => void
}) {
  const { notify } = useScreen()
  const save = useWrite(saveRule(initial ? scopeKey(initial) : quiet ? "*/*" : "new"))

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const defaultValues = initial || quiet
    ? deliveryRuleValues(initial, quiet, zone)
    : newRuleValues(existing?.find((rule) => rule.app === "*" && rule.category === "*"), zone)
  const schema = useMemo(() => deliveryRuleForm(existing), [existing])

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (exit._tag !== "Success") return

        notify(receipt)
        close()
      })
  })

  return {
    form,
    pending: save.pending,
    failure: save.result._tag === "Failure" && !save.pending
      ? failureMessage(save.result) ?? "Couldn’t save this. Check your connection and try again."
      : undefined
  }
}
