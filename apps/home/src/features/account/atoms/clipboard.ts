/**
 * Copying to the system clipboard.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

/**
 * Write `text` to the clipboard. Fails when the browser refuses, for example without a user gesture.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const copyTextAtom = Atom.fn((text: string) => Effect.tryPromise(() => navigator.clipboard.writeText(text)))
  .pipe(Atom.setIdleTTL(0))
