/**
 * The confirmation that every access change goes through.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessChange } from "@envoyos/api/Dashboard"
import { Exit } from "effect"
import type { ReactNode } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { changeAccess } from "../atoms/access.ts"

/**
 * Sends one access change.
 * @internal
 */
export type Send = (payload: typeof AccessChange.Type) => void

/**
 * Asks before it changes the access record `id`, then shows the action's receipt. `request` builds the change and
 * passes it to `send`, so a dialog with a form can validate before it sends.
 * @internal
 */
export function AccessConfirm({ id, title, action, request, disabled, close, children }: {
  id: string
  title: string
  action: { readonly label: string; readonly receipt: string; readonly danger: boolean }
  request: (send: Send) => void
  disabled?: boolean
  close: () => void
  children: ReactNode
}) {
  const { notify } = useScreen()
  const write = useWrite(changeAccess(id))

  function send(payload: typeof AccessChange.Type) {
    void write.submit(payload).then((exit) => {
      if (!Exit.isSuccess(exit)) return

      notify(action.receipt)
      close()
    })
  }

  return (
    <Confirm
      title={title}
      action={action.label}
      danger={action.danger}
      pending={write.pending}
      disabled={disabled ?? false}
      failure={write.message()}
      onConfirm={() => request(send)}
      onCancel={close}
    >
      {children}
    </Confirm>
  )
}
