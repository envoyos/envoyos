/**
 * Pending, failure and refresh states for one route-owned query.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { useRouteContext } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import type { ReactNode } from "react"

import { LoadFailure } from "./LoadFailure.tsx"
import { RefreshFailed } from "./RefreshFailed.tsx"

/**
 * Render `children` from the last success. Only a first-load failure replaces the content. A failed refresh keeps
 * the last results and shows a notice whose Retry refreshes this atom alone.
 *
 * ```tsx
 * export function RunsScreen() {
 *   return (
 *     <QueryState atom={runsAtom(undefined)} name="runs" pending={<RunsSkeleton />}>
 *       {(page) => <RunList runs={page.items} />}
 *     </QueryState>
 *   )
 * }
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueryState<A, E>({ atom, name, pending, children }: {
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  name: string
  pending: ReactNode
  children: (value: A) => ReactNode
}) {
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const { scenario } = useRouteContext({ from: "__root__" })
  const value = AsyncResult.value(result)

  if (Option.isNone(value)) {
    if (!AsyncResult.isFailure(result)) return pending

    return <LoadFailure name={name} offline={scenario === "offline" || !navigator.onLine} retry={refresh} />
  }

  return (
    <>
      {AsyncResult.isFailure(result) && <RefreshFailed retry={refresh} />}
      {children(value.value)}
    </>
  )
}
