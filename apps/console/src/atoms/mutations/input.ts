/**
 * Inputs for a confirmed operator action.
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"
import type { Atom } from "effect/reactivity"

import type { Change } from "../../features/records/model/actions.ts"

/**
 * Select the operation before submitting the form so pending states stay independent.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Operation = (
  input: Omit<Change, "action"> & { params: { id: string } },
  get: Atom.FnContext
) => Effect.Effect<unknown, unknown>
