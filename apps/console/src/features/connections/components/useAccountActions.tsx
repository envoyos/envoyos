/**
 * Check, reconnect or disconnect one account, from a list row or its page.
 * @stability unstable
 * @since 0.0.1
 */
import { Exit } from "effect"
import { type ReactNode, useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { disconnectAccount, testAccount } from "../atoms/accounts.ts"
import type { Account } from "../model/account.ts"
import { accountActions } from "../model/accountActions.ts"
import { useApiSignIn } from "./ApiSignIn.tsx"
import { ConnectDialog } from "./ConnectDialog.tsx"

/**
 * The account's writes and the dialogs they open.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccountControls {
  readonly checking: boolean
  readonly reconnecting: boolean
  readonly check: () => void
  readonly reconnect: () => void
  readonly disconnect: () => void
  /** The open dialog. Render it where the buttons are. */
  readonly dialog: ReactNode
}

/**
 * Checking answers in a toast. An API with its own sign-in page reconnects there at once; every other account opens
 * the connect dialog.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useAccountActions(account: Account): AccountControls {
  const { notify } = useScreen()
  const [open, setOpen] = useState<"reconnect" | "disconnect">()
  const test = useWrite(testAccount(account.id))
  const remove = useWrite(disconnectAccount(account.id))
  const { signIn, waiting } = useApiSignIn()

  const close = () => setOpen(undefined)

  return {
    checking: test.pending,
    reconnecting: waiting,
    check: () =>
      void test.submit().then((exit) =>
        notify(Exit.isSuccess(exit) ? accountActions.test.receipt : "Couldn’t check this account. Try again.")
      ),
    reconnect: () => {
      if (account.provider !== "openapi") return setOpen("reconnect")

      signIn({ reconnect: account.id }, undefined, () => notify("Sign-in couldn’t start. Try again."))
    },
    disconnect: () => setOpen("disconnect"),
    dialog: open === "reconnect" ? <ConnectDialog current={account} close={close} /> : open === "disconnect" ?
      (
        <Confirm
          title={"Disconnect " + account.label + "?"}
          action={accountActions.disconnect.label}
          danger={accountActions.disconnect.danger}
          pending={remove.pending}
          failure={remove.message()}
          onCancel={close}
          onConfirm={() =>
            void remove.submit().then((exit) => {
              if (Exit.isFailure(exit)) return

              notify(accountActions.disconnect.receipt)
              close()
            })}
        >
          <p>Apps stop using it right away.</p>
        </Confirm>
      ) :
      null
  }
}
