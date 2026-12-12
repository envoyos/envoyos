import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import { type ReactNode, useCallback, useMemo } from "react"

/**
 * What an atom read, once it has: while it loads, a skeleton measured from `sample` (so nothing shifts when it lands);
 * when it fails, what couldn't load and the way to try again; then `children` with the answer. A refresh keeps the
 * last answer on screen.
 */
export function Loaded<A, E>({
  atom,
  sample,
  what,
  children
}: {
  readonly atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /** Stands in for the answer to draw the skeleton. */
  readonly sample: A
  /** What loads, as the problem and the screen reader say it: "your devices". */
  readonly what: string
  readonly children: (value: A) => ReactNode
}) {
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  // Boxed, because the skeleton reads `null` as still loading and `null` can be the answer (no Telegram linked).
  const data = useMemo(() => AsyncResult.isSuccess(result) ? { value: result.value } : undefined, [result])
  const boxedSample = useMemo(() => ({ value: sample }), [sample])
  const render = useCallback((box: { readonly value: A }) => children(box.value), [children])
  if (AsyncResult.isFailure(result)) {
    return <LoadProblem onRetry={retry} className="my-3">{`Couldn't load ${what}.`}</LoadProblem>
  }
  return <Skeleton data={data} sample={boxedSample} label={`Loading ${what}`}>{render}</Skeleton>
}
