/**
 * The activity timeline's pages, each with its rows' references resolved in one request.
 * @stability unstable
 * @since 0.0.1
 */
import { activity } from "@envoyos/api/Activity"
import { references } from "@envoyos/api/References"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Effect, Exit } from "effect"
import { Atom } from "effect/reactivity"

const list = Endpoint.make(activity.endpoints.list, { baseUrl: "" })
const resolve = Endpoint.make(references.endpoints.resolve, { baseUrl: "" })

/**
 * The page after `cursor`, or the newest page for the empty cursor. A page whose references Core cannot resolve still
 * lists its events; their chips read unavailable.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const activityPageAtom = Atom.family((cursor: string) =>
  Connection.runtime.atom(Effect.gen(function*() {
    const page = yield* Endpoint.declared(list({ query: cursor ? { cursor } : {} }))
    const resolved = page.items.length === 0
      ? undefined
      : yield* Effect.exit(
        Endpoint.declared(resolve({ payload: { references: page.items.map((event) => event.reference) } }))
      )
    const items = resolved && Exit.isSuccess(resolved) ? resolved.value.items : []

    return { rows: page.items.map((event, index) => ({ event, resolution: items[index] })), next: page.next }
  })).pipe(Atom.setIdleTTL("1 minute"))
)
