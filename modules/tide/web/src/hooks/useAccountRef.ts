import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { useMemo } from "react"
import { accountProfilesAtom } from "../atoms/accounts.ts"
import { accountRefOf } from "../lib/accountRef.ts"

/** An account as `@envoyos/tide-ui` shows it, with its captured X image, name and check once the overviews hold them. */
export function useAccountRef(account: Account): AccountRef {
  const profile = useAtomValue(accountProfilesAtom).get(account.id) ?? null
  return useMemo(() => accountRefOf(account, profile), [account, profile])
}

/** Every account's ref by its id, for lists that show several accounts. */
export function useAccountRefs(accounts: ReadonlyArray<Account>): ReadonlyMap<string, AccountRef> {
  const profiles = useAtomValue(accountProfilesAtom)
  return useMemo(
    () =>
      new Map(
        accounts.map((account) => [account.id as string, accountRefOf(account, profiles.get(account.id) ?? null)])
      ),
    [accounts, profiles]
  )
}
