/**
 * Confirm removing one app's access to an account.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { Exit } from "effect"
import { use } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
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

  const app = use(AppIdentities).get(binding.app)?.name ?? appName(binding.app)
  const { label, receipt, danger } = bindingActions.revoke

  return (
    <Confirm
      title={label + "?"}
      action={label}
      danger={danger}
      pending={revoke.pending}
      failure={revoke.message()}
      onCancel={close}
      onConfirm={() =>
        void revoke.submit({ revision: binding.revision }).then((exit) => {
          if (Exit.isFailure(exit)) return

          notify(receipt)
          close()
        })}
    >
      <p>{app} stops using this account right away. Agents that need it pause until you review them.</p>
    </Confirm>
  )
}
