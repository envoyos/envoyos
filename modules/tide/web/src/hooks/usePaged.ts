import { useAtomValue } from "@effect/atom-react/Hooks"
import { RegistryContext } from "@effect/atom-react/RegistryContext"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import { useCallback, useContext, useMemo, useState } from "react"
import { type Loaded, loadedOf, type Page, pageKey, pagesKey } from "../lib/paging.ts"

/** A list paged by keyset: what loaded so far, the next page when asked for, and the failed page again. */
export interface Paged<A> extends Loaded<A> {
  readonly loadMore: () => void
  readonly retry: () => void
}

/**
 * Reads a list page by page: the first page of `query` at once, each next one on `loadMore`. A new `query` starts
 * again from its first page.
 */
export function usePaged<A, E>(
  pages: (key: string) => Atom.Atom<ReadonlyArray<AsyncResult.AsyncResult<Page<A>, E>>>,
  page: (key: string) => Atom.Atom<AsyncResult.AsyncResult<Page<A>, E>>,
  query: string
): Paged<A> {
  const registry = useContext(RegistryContext)
  const [state, setState] = useState<{ readonly query: string; readonly tokens: ReadonlyArray<string> }>(() => ({
    query,
    tokens: [""]
  }))
  const tokens = useMemo(() => state.query === query ? state.tokens : [""], [query, state])
  const loaded = loadedOf(useAtomValue(pages(pagesKey(query, tokens))), tokens)

  const { next, failedToken } = loaded
  const loadMore = useCallback(() => {
    if (next === null || tokens.includes(next)) return
    setState({ query, tokens: [...tokens, next] })
  }, [next, query, tokens])
  const retry = useCallback(() => {
    if (failedToken !== null) registry.refresh(page(pageKey(query, failedToken)))
  }, [failedToken, page, query, registry])

  return { ...loaded, loadMore, retry }
}
