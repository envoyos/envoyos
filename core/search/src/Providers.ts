/**
 * Resource enumeration and permission checks required of search providers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { Database } from "@envoyos/database/Database"
import { RecordId } from "@envoyos/sdk/Resource"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { type Effect, Schema } from "effect"

const key = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,255}$/))
const path = Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/))
const content = Schema.String.check(Schema.makeFilter((value) => !value.includes("\0")))

/**
 * Schema for a provider revision, including deletions. `links` replaces the links of the earlier revision.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecordInput = Schema.Struct({
  id: RecordId,
  owner: key,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  title: content.check(Schema.isMaxLength(1024)),
  text: content.check(Schema.isMaxLength(65536)),
  deleted: Schema.optionalKey(Schema.Boolean),
  links: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      relation: key,
      target: Schema.Struct({ app: key, kind: key, id: Schema.NonEmptyString.check(Schema.isMaxLength(256)) })
    })).check(Schema.isMaxLength(256))
  )
})

/**
 * Removes NUL characters and cuts the title and text to their limits on a code point boundary. Only the key,
 * owner and revision can still make the record invalid.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const normalizeRecord = (row: RecordInput): RecordInput => ({
  ...row,
  title: cut(row.title, 1024),
  text: cut(row.text, 65536)
})

// Limits count UTF-16 code units, as `Schema.isMaxLength` does. A cut never leaves half of a surrogate pair.
function cut(value: string, limit: number) {
  const clean = value.replaceAll("\0", "")
  if (clean.length <= limit) return clean

  const end = /[\uD800-\uDBFF]/.test(clean[limit - 1]) ? limit - 1 : limit
  return clean.slice(0, end)
}

/**
 * A provider's projection of one searchable resource at a particular revision.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RecordInput = typeof RecordInput.Type

/**
 * Caller and grant context used to isolate search results and recheck access.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Viewer = {
  readonly owner: string
  readonly audience: "owner" | "guest" | "public"
  readonly grantRevision: string
  readonly environment: string
  readonly connectionId?: string
  readonly targetId?: string
}

/**
 * A provider's current view of one record, with an optional link that replaces the route-based one.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Resolved = RecordInput & { readonly link?: string }

/**
 * A source that enumerates indexable revisions and resolves candidates for the current viewer. `resolveMany` answers
 * a batch of IDs in one query and returns only the records the viewer may see now, keyed by ID. An ID that is
 * missing, malformed or hidden from the viewer is absent from the map.
 *
 * @stability unstable
 * @category protocols
 * @since 0.0.1
 */
export interface Provider {
  readonly app: string
  readonly kind: string
  readonly route: string
  readonly suffix?: string
  readonly localOnly?: boolean
  readonly listOnly?: boolean
  readonly load?: (id: string) => Effect.Effect<ReadonlyArray<RecordInput>, EffectDrizzleQueryError, Database>
  readonly enumerate: (
    after: string | undefined,
    limit: number
  ) => Effect.Effect<ReadonlyArray<RecordInput>, EffectDrizzleQueryError, Database>
  readonly resolveMany: (
    viewer: Viewer,
    ids: ReadonlyArray<string>
  ) => Effect.Effect<ReadonlyMap<string, Resolved>, EffectDrizzleQueryError, Database>
}

/**
 * A rejected search operation, including conflicts during rebuild or activation.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class SearchError extends Schema.TaggedError<SearchError>()("SearchError", {
  reason: Schema.Literals([
    "InvalidProvider",
    "InvalidRecord",
    "InvalidPage",
    "UnknownModel",
    "Incomplete",
    "RegistryChanged",
    "Busy"
  ])
}) {}

/**
 * Checks provider uniqueness and the route constraints for search links.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function registered(providers: ReadonlyArray<Provider>) {
  const names = new Set<string>()
  for (const { app, kind, route, suffix, listOnly } of providers) {
    const name = app + ":" + kind
    if (
      !Schema.is(key)(app) || !Schema.is(key)(kind) || !Schema.is(path)(route) || !route.startsWith("/" + app + "/") ||
      (suffix !== undefined && (!Schema.is(path)(suffix) || listOnly)) || names.has(name)
    ) return false
    names.add(name)
  }
  return true
}

/**
 * Computes a hexadecimal SHA-256 digest of the JSON representation.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const digest = (value: unknown) => sha256Hex(JSON.stringify(value))

/**
 * Identifies the resource, owner and searchable content for a freshness check.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const fingerprint = (row: RecordInput) => digest([row.id, row.owner, row.title, row.text])
