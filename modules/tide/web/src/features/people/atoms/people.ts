// People: the smart lists of an account and people found by name, page by page; a person in full, their exchanges
// with an account, their latest posts.
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { SmartList } from "@envoyos/tide-domain/people/SmartLists"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, TideApiClient } from "../../../lib/api/client.ts"
import { pageKey, pageOfKey, pagesFamily } from "../../../lib/paging.ts"

const PAGE_SIZE = 30
const keys = [liveReactivityKey]

const tokenOf = (token: string) => token === "" ? {} : { pageToken: token }

const listPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  const { account, list } = JSON.parse(query) as { readonly account: AccountId; readonly list: SmartList }
  return TideApiClient.query("people", "list", {
    params: { list },
    query: { account, pageSize: PAGE_SIZE, ...tokenOf(token) },
    reactivityKeys: keys
  })
})

/** A smart list's page atom and its pages read together, for `usePaged`. */
export const listPages = { page: listPageAtom, pages: pagesFamily(listPageAtom) }

/** A list's query key, for `usePaged` and for its first page's count. */
export const listQuery = (account: AccountId, list: SmartList): string => JSON.stringify({ account, list })

/** A list's first page: its tab counts the people on it. */
export const listFirstPageAtom = (account: AccountId, list: SmartList) =>
  listPageAtom(pageKey(listQuery(account, list), ""))

const searchPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  return TideApiClient.query("people", "search", {
    query: { q: query, pageSize: PAGE_SIZE, ...tokenOf(token) },
    reactivityKeys: keys
  })
})

/** People found by name, handle, bio or tag, for `usePaged` (the query is the words). */
export const searchPages = { page: searchPageAtom, pages: pagesFamily(searchPageAtom) }

const historyPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  const { handle, account } = JSON.parse(query) as { readonly handle: string; readonly account: AccountId }
  return TideApiClient.query("people", "history", {
    params: { handle },
    query: { account, pageSize: 20, ...tokenOf(token) },
    reactivityKeys: [liveReactivityKey]
  })
})

/** A person's exchanges with one account, both ways, newest first, for `usePaged`. */
export const historyPages = { page: historyPageAtom, pages: pagesFamily(historyPageAtom) }

/** A person's latest posts tide saw, newest first: the first is the one "Suggest a reply" answers. */
export const personPostsAtom = Atom.family((handle: string) =>
  TideApiClient.query("library", "search", {
    query: { author: handle, pageSize: 6 },
    reactivityKeys: [liveReactivityKey]
  })
)
