// The library: posts found by search, page by page; a post in full with its thread; the posts the user saved.
import type { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, TideApiClient } from "../../../lib/api/client.ts"
import { pageOfKey, pagesFamily } from "../../../lib/paging.ts"
import { type LibrarySearch, searchQuery } from "../model/search.ts"

/** A search's page key query: the URL's search and the account the sidebar scopes to. */
export interface SearchKey {
  readonly search: LibrarySearch
  readonly scoped?: AccountId
}

const PAGE_SIZE = 25

const searchPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  const { search, scoped } = JSON.parse(query) as SearchKey
  return TideApiClient.query("library", "search", {
    query: {
      ...searchQuery(search, Date.now(), scoped),
      pageSize: PAGE_SIZE,
      ...(token === "" ? {} : { pageToken: token })
    },
    reactivityKeys: [liveReactivityKey]
  })
})

/** The search's page atom and its pages read together, for `usePaged`. */
export const searchPages = { page: searchPageAtom, pages: pagesFamily(searchPageAtom) }

const savedPageAtom = Atom.family((key: string) => {
  const { token } = pageOfKey(key)
  return TideApiClient.query("library", "saved", {
    query: { pageSize: PAGE_SIZE, ...(token === "" ? {} : { pageToken: token }) },
    reactivityKeys: [liveReactivityKey]
  })
})

/** The saved posts, for `usePaged`. */
export const savedPages = { page: savedPageAtom, pages: pagesFamily(savedPageAtom) }

/** A post in full: its counts over time, sightings, the accounts' states and its growth. */
export const postAtom = Atom.family((id: XPostId) =>
  TideApiClient.query("library", "get", { params: { id }, reactivityKeys: [liveReactivityKey] })
)

/** The conversation a post is in, oldest first. */
export const threadAtom = Atom.family((id: XPostId) =>
  TideApiClient.query("library", "thread", { params: { id }, reactivityKeys: [liveReactivityKey] })
)
