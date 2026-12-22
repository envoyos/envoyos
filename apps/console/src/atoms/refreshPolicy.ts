/**
 * The Console's only timers: polling and the clock, both paused while the tab is hidden.
 * @stability unstable
 * @since 0.0.1
 */
import { Duration } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

/**
 * Whether the document is visible. Outside a browser it is always visible.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const pageVisibleAtom = Atom.readable((get) => {
  if (typeof document === "undefined") return true

  const update = () => get.setSelf(document.visibilityState === "visible")
  document.addEventListener("visibilitychange", update)
  get.addFinalizer(() => document.removeEventListener("visibilitychange", update))

  return document.visibilityState === "visible"
})

/**
 * Refresh a query on an interval while the page is visible. `every` picks the interval from the latest result, so a
 * busy host can poll faster than an idle one; `undefined` stops polling. A hidden page makes no requests. When it
 * becomes visible again, data older than the interval refreshes at once.
 *
 * Refresh and invalidation still go to the source atom, so read the wrapped atom and preload either one.
 *
 * ```ts
 * import { EnvoyosApiClient } from "@envoyos/client/Atoms"
 * import { queryKeys } from "@envoyos/client/QueryKeys"
 * import { AsyncResult } from "effect/reactivity"
 * import { refreshWhileVisible } from "./atoms/refreshPolicy.ts"
 *
 * export const deliveryAtom = EnvoyosApiClient.query("telemetry", "delivery", {
 *   reactivityKeys: queryKeys.telemetry.list,
 *   timeToLive: "1 minute"
 * }).pipe(refreshWhileVisible(() => "20 seconds"))
 * ```
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const refreshWhileVisible =
  <A, E>(every: (result: AsyncResult.AsyncResult<A, E>) => Duration.Input | undefined) =>
  (self: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Atom.Atom<AsyncResult.AsyncResult<A, E>> =>
    Atom.transform(self, (get) => {
      const result = get(self)
      const interval = every(result)

      if (interval === undefined || result.waiting || !get(pageVisibleAtom)) return result

      const age = AsyncResult.isSuccess(result) ? Date.now() - result.timestamp : 0
      const handle = setTimeout(() => get.refresh(self), Math.max(0, Duration.toMillis(interval) - age))
      get.addFinalizer(() => clearTimeout(handle))

      return result
    }, { initialValueTarget: self })

/**
 * The current time in Unix milliseconds, updated on each second boundary while the page is visible. Read it through
 * `useNow`.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const nowAtom = Atom.readable((get) => {
  const now = Date.now()
  if (!get(pageVisibleAtom)) return now

  const handle = setTimeout(() => get.refreshSelf(), 1000 - now % 1000)
  get.addFinalizer(() => clearTimeout(handle))

  return now
})
