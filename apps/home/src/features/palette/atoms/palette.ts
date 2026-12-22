/**
 * The palette's reads and its one write: the owner's search across apps, the operations Home can run, and a run of one
 * of them. They load with the palette, never with the desktop.
 * @stability unstable
 * @since 0.0.1
 */
import { operations } from "@envoyos/api/Operations"
import { workspaceSearch } from "@envoyos/api/Settings"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

// The typed operator client would add every API group to the palette's chunk.
const find = Endpoint.make(workspaceSearch.prefix("/system").endpoints.find, { baseUrl: "" })
const list = Endpoint.make(operations.endpoints.list, { baseUrl: "" })
const run = Endpoint.make(operations.endpoints.run, { baseUrl: "" })

/**
 * The owner's search results for one query, at most 8. The empty query answers nothing without a request. A query is
 * one family member, so typing back to an earlier query reads its answer again while it is mounted.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchAtom = Atom.family((query: string) =>
  Connection.runtime.atom(
    query === "" ? Effect.succeed({ items: [], count: 0 }) : Endpoint.declared(find({ payload: { query, limit: 8 } }))
  ).pipe(Atom.setIdleTTL("30 seconds"))
)

/**
 * The operations Home can run, read each time the palette opens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const operationsAtom = Connection.runtime.atom(Endpoint.declared(list({}))).pipe(Atom.setIdleTTL(0))

/**
 * Run one operation for the owner. The answer says whether it finished, failed or is still going.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const runOperationAtom = Connection.runtime.fn((input: Endpoint.Input<typeof operations.endpoints.run>) =>
  Endpoint.declared(run(input))
).pipe(Atom.setIdleTTL(0))
