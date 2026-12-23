/**
 * Searchable operation metadata shared by the CLI, Scalar explorer and approved apps.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { OAuthProvider, TokenProvider } from "@envoyos/protocol/Integrations"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { reject } from "./Authority.ts"
import { compiled, compileRoute } from "./providers/OpenApi.ts"
import { operations, registered } from "./providers/Operations.ts"
import { adapters } from "./providers/Registry.ts"
import { connections } from "./Schema.ts"

/**
 * Supported authentication methods. Account identity is resolved by the provider.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providers = [
  { id: "openapi", authentication: ["none", "bearer", "header-api-key", "oauth2"], targets: ["server"] },
  ...Object.entries(adapters).map(([id, adapter]) => ({
    id,
    authentication: [
      ...id === "workspace" ? ["owner"] : [],
      ...OAuthProvider.literals.some((name) => name === id) ? ["oauth2"] : [],
      ...TokenProvider.literals.some((name) => name === id) ? ["api-token"] : [],
      ...id === "posthog" ? ["personal-api-key"] : []
    ],
    targets: adapter.kinds
  }))
]

/**
 * Resolve dynamic operations for this owner without caching credentials or stale grants.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const imported = Effect.fn("Catalogue.imported")(function*(owner: OwnerId) {
  const db = yield* Database
  const rows = yield* db.select({ routes: connections.routes, origin: connections.origin }).from(connections).where(
    and(eq(connections.owner, owner), eq(connections.provider, "openapi"), eq(connections.state, "active"))
  )
  return rows.flatMap((row) => row.routes?.map((r) => compileRoute(r, row.origin)) ?? [])
})

/**
 * Searches only the operation set visible to the caller.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function search(query = "", allowed?: ReadonlySet<string>, extra: typeof operations = []) {
  const words = query.toLowerCase().split(/\s+/)

  return [...operations, ...extra].filter((item) => {
    if (allowed && !allowed.has(item.name)) return false

    const haystack = [item.name, item.target, item.description, item.risk].join(" ").toLowerCase()

    return words.every((word) => haystack.includes(word))
  }).map(({ name, description, target, risk, provider, scopes, paged }) => ({
    name,
    description,
    target,
    risk,
    provider,
    scopes,
    paged,
    approval: risk !== "read"
  }))
}

/**
 * Describes both wire schemas without exporting authenticated request builders.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const describe = Effect.fnUntraced(
  function*(name: string, allowed?: ReadonlySet<string>, extra: typeof operations = []) {
    const operation = registered.get(name) ?? extra.find((o) => o.name === name)

    if (!operation || allowed && !allowed.has(name)) return yield* reject("Missing")

    const route = compiled.get(operation)
    if (route) {
      const input: Schema.JsonObject = {
        schema: { type: "object", properties: route.properties, required: route.required, additionalProperties: false }
      }
      const output: Schema.JsonObject = { schema: {} }
      return { name, input, output }
    }
    const schema = (document: unknown) =>
      Schema.decodeUnknownEffect(Schema.JsonObject)(document).pipe(Effect.mapError(() => reject("Invalid")))

    return {
      name,
      input: yield* schema(Schema.toJsonSchemaDocument(operation.input)),
      output: yield* schema(Schema.toJsonSchemaDocument(operation.output))
    }
  }
)
