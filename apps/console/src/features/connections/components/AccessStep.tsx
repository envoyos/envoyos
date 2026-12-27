/**
 * The last step of connecting an account: which apps may use it.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { DialogBody, DialogClose, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { SettingsList } from "@envoyos/ui/settings-list"
import { AsyncResult } from "effect/reactivity"

import { accountsAtom } from "../atoms/accounts.ts"
import { AccessSwitches } from "./AccessSwitches.tsx"
import { AccountMark } from "./AccountMark.tsx"

/**
 * One switch for each app, saved as it changes. `account` is the ID of the account just connected.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessStep({ account: id }: { account: string }) {
  const accounts = useAtomValue(accountsAtom)
  const account = AsyncResult.isSuccess(accounts) ? accounts.value.find((item) => item.id === id) : undefined

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2.5">
          {account && <AccountMark provider={account.provider} large />}
          Which apps can use {account?.label ?? "this account"}?
        </DialogTitle>
      </DialogHeader>
      <DialogBody>
        {account && (
          <SettingsList aria-label="Apps">
            <AccessSwitches account={account} />
          </SettingsList>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose size="md" variant="primary">Done</DialogClose>
      </DialogFooter>
    </>
  )
}
