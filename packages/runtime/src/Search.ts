/**
 * Offer an owner-only revision to the installation's local index, read the records that link to this app's own, and
 * search the owner's records of this app's kinds and the kinds the owner granted it.
 * @stability unstable
 * @since 0.0.1
 */
import { BacklinkPage, type BacklinkQuery, Hits, type Projection, type Query } from "@envoyos/sdk/Search"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * False means indexing was declined. Transport failures remain retryable by the outbox.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const project = Effect.fn("Search.project")(function*(row: typeof Projection.Type) {
  const session = yield* InstalledSession
  return yield* session.invoke("search.index", row.kind, row).pipe(
    Effect.map((value) => value === true),
    Effect.catchTag("AccessDenied", () => Effect.succeed(false))
  )
})

/**
 * The indexed records, in any installed app, that link to this app's record of `kind` with id `query.id`. Needs the
 * `links.read` capability and the owner's session, and fails `AccessDenied` without the grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const backlinks = Effect.fn("Search.backlinks")(function*(kind: string, query: typeof BacklinkQuery.Type) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("links.read", kind, query)

  return yield* Schema.decodeUnknownEffect(BacklinkPage)(value)
})

/**
 * Searches the owner's records of this app's own kinds and of each kind the owner granted it in `uses[].search`, or
 * only `input.kinds`. Needs the `search.query` capability and the owner's session. Fails `AccessDenied` without the
 * grant, for a guest and for a kind the app may not search.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const query = Effect.fn("Search.query")(function*(input: typeof Query.Type) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("search.query", "*", input)

  return yield* Schema.decodeUnknownEffect(Hits)(value)
})
