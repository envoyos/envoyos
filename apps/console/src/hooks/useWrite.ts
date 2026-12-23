/**
 * One hook for every feature write.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Cause, type Exit, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useCallback } from "react"

import { type FailureCopy, writeFailure } from "../lib/failureMessage.ts"

/**
 * Read and submit one write atom. Pass the family entry for the record the user acted on, so another row's write
 * never shows as pending here.
 *
 * `submit` resolves with the exit, so a dialog can close on success without an effect. `message` is the text to show
 * once a submit fails, including a lost connection (see `writeFailure`). `failure` is the typed error of the last
 * failed submit, for a `_tag` switch only: it is `undefined` after a transport failure.
 *
 * ```tsx
 * import { useWrite } from "./hooks/useWrite.ts"
 *
 * function RetryButton({ id, generation }: { id: string; generation: number }) {
 *   const retry = useWrite(retryRun(id))
 *   return (
 *     <>
 *       <Button loading={retry.pending} onClick={() => void retry.submit({ generation })}>Retry</Button>
 *       {retry.message() && <p role="alert">{retry.message()}</p>}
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
  const message = useCallback((copy?: FailureCopy) => writeFailure(result, copy), [result])

  return {
    result,
    pending: result.waiting,
    submit,
    reset,
    message,
    failure: AsyncResult.isFailure(result) ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  }
}
