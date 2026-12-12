import type { AccountId } from "@envoyos/tide-domain/Ids"

/** Which accounts the screens show: the ones picked, or none picked for every account. */
export type AccountScope = ReadonlyArray<AccountId>

/** Every account shown. */
export const ALL_ACCOUNTS: AccountScope = []

/**
 * `scope` with `account` switched in or out. Picking the last account not yet shown, or putting back the only one
 * shown, shows every account, so the picker never ends on nothing.
 */
export const toggleScope = (
  scope: AccountScope,
  account: AccountId,
  accounts: ReadonlyArray<AccountId>
): AccountScope => {
  const next = scope.includes(account) ? scope.filter((id) => id !== account) : [...scope, account]
  return next.length === 0 || accounts.every((id) => next.includes(id)) ? ALL_ACCOUNTS : next
}

/** The accounts `scope` shows, in the accounts' order; every account when none it names is still there. */
export const accountsInScope = <A extends { readonly id: AccountId }>(
  accounts: ReadonlyArray<A>,
  scope: AccountScope
): ReadonlyArray<A> => {
  const shown = accounts.filter((account) => scope.includes(account.id))
  return shown.length === 0 ? accounts : shown
}
