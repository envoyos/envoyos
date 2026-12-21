import { Database, type Transaction } from "@envoyos/database/Database"
import { type Actor, provideRequest, type RequestContext } from "@envoyos/identity/Contract"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

/** Provides `tx`, `actor` and a local request context at time 1234 unless `request` overrides it. */
export const inRequest = (
  tx: Transaction,
  actor?: Actor,
  request: Partial<RequestContext["Service"]> = {}
) => provideRequest(tx, actor, { now: 1234, apps: [], origin: "local", traceId: randomUUID(), ...request })

/** Runs `work` in its own transaction as `actor`, as an HTTP handler would. */
export const transactAs =
  (actor?: Actor, request: Partial<RequestContext["Service"]> = {}) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
    Effect.flatMap(Database, (db) => db.transaction((tx) => inRequest(tx, actor, request)(work)))

/** The services of one request as a single value, for tests that vary one field at a time. */
export type RequestValues = RequestContext["Service"] & { readonly tx: Transaction; readonly actor?: Actor | undefined }

/** Provides the services that `values` names. */
export const asRequest = ({ tx, actor, ...request }: RequestValues) => provideRequest(tx, actor, request)
