import type { AccountXProfile } from "@envoyos/tide-domain/accounts/Account"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { type AccountScope, accountsInScope, ALL_ACCOUNTS } from "../lib/accountScope.ts"
import { accountsReactivityKey, liveReactivityKey, TideApiClient } from "../lib/api/client.ts"

/** The user's active X accounts, oldest first. */
export const accountsAtom = TideApiClient.query("accounts", "list", {
  query: {},
  reactivityKeys: [accountsReactivityKey, liveReactivityKey]
})

/** Each active account with its followers (now and a week ago), last capture and last analytics. */
export const accountOverviewsAtom = TideApiClient.query("accounts", "overview", {
  reactivityKeys: [accountsReactivityKey, liveReactivityKey]
})

/** Which accounts the screens show: every account, or the ones picked. Kept while the app is open. */
export const accountScopeAtom = Atom.make<AccountScope>(ALL_ACCOUNTS).pipe(Atom.keepAlive)

/** The accounts the screens show now: every account, or the ones picked. */
export const scopedAccountsAtom = Atom.make((get) => {
  const scope = get(accountScopeAtom)
  return AsyncResult.map(get(accountsAtom), (accounts) => accountsInScope(accounts, scope))
})

const NO_PROFILES: ReadonlyMap<string, AccountXProfile | null> = new Map()

/** Each account's captured X profile by its id; empty until the overviews load, so avatars fall back to initials. */
export const accountProfilesAtom = Atom.make((get): ReadonlyMap<string, AccountXProfile | null> => {
  const overviews = get(accountOverviewsAtom)
  return AsyncResult.isSuccess(overviews) ?
    new Map(overviews.value.map((overview) => [overview.account.id as string, overview.profile])) :
    NO_PROFILES
})
