/**
 * The generated `web/src/hooks/useWrite.ts`: one hook for every write.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated shared `hooks/useWrite.ts`.
 * @internal
 */
export const useWrite = `import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import type { Exit } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useCallback } from "react"

import { failureMessage } from "../lib/failureMessage.ts"

// Pass the family entry of the record the person acted on, so another record's write never shows as pending here.
// \`submit\` resolves with the exit, so a form can close on success.
export function useWrite<I, A, E>(atom: Atom.AtomResultFn<I, A, E>, overrides?: Record<string, string>) {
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
    failure: AsyncResult.isFailure(result) ? failureMessage(result.cause, overrides) : undefined
  }
}
`
