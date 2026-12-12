import type { Database } from "@envoyos/database/Database"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { type Effect, Schema } from "effect"
import { createHash } from "node:crypto"

const key = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,255}$/))
const path = Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/))
const content = Schema.String.check(Schema.makeFilter((value) => !value.includes("\0")))

export const RecordInput = Schema.Struct({
  id: key,
  owner: key,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  title: content.check(Schema.isMaxLength(1024)),
  text: content.check(Schema.isMaxLength(65536)),
  deleted: Schema.optionalKey(Schema.Boolean)
})
export type RecordInput = typeof RecordInput.Type
export type Viewer = {
  readonly owner: string
  readonly audience: "owner" | "guest" | "public"
  readonly grantRevision: string
  readonly environment: string
  readonly connectionId?: string
  readonly targetId?: string
}

/** @stability unstable */
export interface Provider {
  readonly app: string
  readonly kind: string
  readonly route: string
  readonly suffix?: string
  readonly listOnly?: boolean
  readonly enumerate: (
    after: string | undefined,
    limit: number
  ) => Effect.Effect<ReadonlyArray<RecordInput>, EffectDrizzleQueryError, Database>
  readonly resolve: (
    viewer: Viewer,
    id: string
  ) => Effect.Effect<RecordInput | undefined, EffectDrizzleQueryError, Database>
}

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

/** @stability unstable */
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

export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex")
export const fingerprint = (row: RecordInput) => digest([row.id, row.owner, row.title, row.text])
