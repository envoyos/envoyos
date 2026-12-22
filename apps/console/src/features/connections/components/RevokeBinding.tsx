/**
 * Confirm removing one app's access to an account.
 * @stability unstable
 * @since 0.0.1
 */
import { Exit } from "effect"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { revokeBinding } from "../atoms/bindings.ts"
import type { Binding } from "../model/binding.ts"
import { bindingActions } from "../model/bindingActions.ts"

/**
 * Revoke `binding` at the revision shown, then close.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RevokeBinding({ binding, close }: { binding: Binding; close: () => void }) {
  const { notify } = useScreen()
  const revoke = useWrite(revokeBinding(binding.id))

  const { label, receipt, danger } = bindingActions.revoke

  return (
    <Confirm
      title={label + "?"}
      action={label}
      danger={danger}
      pending={revoke.pending}
      failure={revoke.result._tag === "Failure"
        ? failureMessage(revoke.result) ?? "Couldn’t remove this access. Refresh and try again."
        : undefined}
      onCancel={close}
      onConfirm={() =>
        void revoke.submit({ revision: binding.revision }).then((exit) => {
          if (Exit.isFailure(exit)) return

          notify(receipt)
          close()
        })}
    >
      <p>{binding.slot}</p>
      <p>
        Agents using this access will pause at their next automatic run. Review and save each affected agent to resume
        it.
      </p>
    </Confirm>
  )
}
