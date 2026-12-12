import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { accountsAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { openSuggestionsAtom } from "../../../atoms/suggestions.ts"
import { liveReactivityKey, suggestionsReactivityKey, TideApiClient } from "../../../lib/api/client.ts"
import { inTab, isLive } from "../model/home.ts"

const waitingOn = (get: Atom.AtomContext, accounts: ReadonlyArray<Account>): number | undefined => {
  const now = Date.now()
  let waiting = 0
  for (const account of accounts) {
    const open = get(openSuggestionsAtom(account.id))
    if (!AsyncResult.isSuccess(open)) return undefined
    waiting += inTab(open.value.items, "all").filter((entry) => isLive(entry, now)).length
  }
  return waiting
}

/**
 * The Suggestions badge and document title count open suggestions across all accounts. `undefined` until every account's list has loaded.
 */
export const homeWaitingAtom = Atom.make((get): number | undefined => {
  const accounts = get(accountsAtom)
  return AsyncResult.isSuccess(accounts) ? waitingOn(get, accounts.value) : undefined
})

const closedFamily = Atom.family((key: string) => {
  const [account, since] = key.split("|") as [AccountId, string]
  return TideApiClient.query("suggestions", "list", {
    query: { account, status: "posted,skipped,expired", since: DateTime.makeUnsafe(since), pageSize: 50 },
    reactivityKeys: [suggestionsReactivityKey, liveReactivityKey]
  })
})

/** The suggestions of the accounts shown that closed (posted, skipped or expired) since `since`, newest change first. */
export const scopedClosedAtom = Atom.family((since: string) =>
  Atom.make((get) =>
    AsyncResult.flatMap(get(scopedAccountsAtom), (accounts) =>
      AsyncResult.map(
        AsyncResult.all(accounts.map((account) => get(closedFamily(`${account.id}|${since}`)))),
        (pages): ReadonlyArray<Suggestion> =>
          pages.flatMap((page) => page.items).toSorted((a, b) =>
            b.updatedAt.epochMilliseconds - a.updatedAt.epochMilliseconds
          )
      ))
  )
)
