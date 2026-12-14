/**
 * Resource enumeration and permission checks required of search providers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { Database } from "@envoyos/database/Database"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { type Effect, Schema } from "effect"

const key = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,255}$/))
const path = Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/))
const content = Schema.String.check(Schema.makeFilter((value) => !value.includes("\0")))

/**
 * Schema for a provider revision, including deletions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecordInput = Schema.Struct({
  id: key,
  owner: key,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  title: content.check(Schema.isMaxLength(1024)),
  text: content.check(Schema.isMaxLength(65536)),
  deleted: Schema.optionalKey(Schema.Boolean)
})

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
 * A source that enumerates indexable revisions and resolves candidates for the current viewer.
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
  readonly resolve: (
    viewer: Viewer,
    id: string
  ) => Effect.Effect<(RecordInput & { link?: string }) | undefined, EffectDrizzleQueryError, Database>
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
