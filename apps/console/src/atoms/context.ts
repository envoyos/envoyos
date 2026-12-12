/**
 * Console resource groups and display rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"
import { Predicate } from "effect"
import type { Atom } from "effect/reactivity"
import type { Entry, View } from "../features/records/model/records.ts"

/**
 * Project grouped metrics and named settings into display rows.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function rows(value: unknown): Array<Entry> {
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      Predicate.isObject(item) ? { key: String(index), ...item } : { name: String(item) }
    )
  }
  if (!Predicate.isObject(value)) return []
  return Object.entries(value).map(([name, item]) => ({ name, value: item }))
}

/**
 * Project endpoint results into the collection for one route.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export type Projection = (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<Entry>, unknown>
