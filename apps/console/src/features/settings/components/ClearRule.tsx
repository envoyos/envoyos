/**
 * Confirm removing one delivery rule.
 * @stability unstable
 * @since 0.0.1
 */
import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { clearRule, scopeKey } from "../atoms/delivery.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { ruleActions } from "../model/settingsActions.ts"

/**
 * Confirms and removes one delivery rule.
 * @internal
 */
export function ClearRule({ rule, name, close }: { rule: Preference; name: string; close: () => void }) {
  const { notify } = useScreen()
  const clear = useWrite(clearRule(scopeKey(rule)))

  const defaults = rule.app === "*" && rule.category === "*"

  return (
    <Confirm
      title={defaults ? "Reset this rule?" : "Remove the rule for " + name + "?"}
      action={defaults ? "Reset" : ruleActions.clear.label}
      danger={ruleActions.clear.danger}
      pending={clear.pending}
      failure={clear.result._tag === "Failure" && !clear.pending
        ? failureMessage(clear.result) ?? "Couldn’t remove the rule. Check your connection and try again."
        : undefined}
      onCancel={close}
      onConfirm={() =>
        void clear.submit({ app: rule.app, category: rule.category }).then((exit) => {
          if (exit._tag !== "Success") return

          notify(ruleActions.clear.receipt)
          close()
        })}
    >
      <p>
        {defaults
          ? "Alerts go to your inbox only, and quiet hours turn off."
          : "These alerts follow the rule for everything again."}
      </p>
    </Confirm>
  )
}
