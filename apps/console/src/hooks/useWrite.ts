/**
 * One hook for every feature write.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Cause, type Exit, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useCallback } from "react"

/**
 * Read and submit one write atom. Pass the family entry for the record the user acted on, so another row's write
 * never shows as pending here.
 *
 * `submit` resolves with the exit, so a dialog can close on success without an effect. `failure` is the typed error
 * of the last failed submit, for `failureMessage` or a `_tag` switch.
 *
 * ```tsx
 * import { useWrite } from "./hooks/useWrite.ts"
 * import { failureMessage } from "./lib/failureMessage.ts"
 *
 * function RetryButton({ id, generation }: { id: string; generation: number }) {
 *   const retry = useWrite(retryRun(id))
 *   return (
 *     <>
 *       <Button loading={retry.pending} onClick={() => void retry.submit({ generation })}>Retry</Button>
 *       {retry.failure && <p role="alert">{failureMessage(retry.result)}</p>}
 *     </>
 *   )
 * }
 * ```
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useWrite<I, A, E>(atom: Atom.AtomResultFn<I, A, E>) {
  const result = useAtomValue(atom)
  const run = useAtomSet(atom, { mode: "promiseExit" })
  const set = useAtomSet(atom)
  const submit = useCallback((input: I): Promise<Exit.Exit<A, E>> => run(input), [run])
  const reset = useCallback(() => set(Atom.Reset), [set])

  return {
    result,
    pending: result.waiting,
    submit,
    reset,
    failure: AsyncResult.isFailure(result) ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  }
}
