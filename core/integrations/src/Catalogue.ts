/**
 * Searchable operation metadata shared by the CLI, Scalar explorer and approved apps.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { oauthProvider, tokenProvider } from "@envoyos/protocol/Integrations"
import { Effect, Schema } from "effect"

import { reject } from "./Authority.ts"
import { operations, registered } from "./providers/Operations.ts"
import { adapters } from "./providers/Registry.ts"

/**
 * Supported authentication methods. Account identity is resolved by the provider.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providers = Object.entries(adapters).map(([id, adapter]) => ({
  id,
  authentication: [
    ...id === "workspace" ? ["owner"] : [],
    ...oauthProvider.literals.some((name) => name === id) ? ["oauth2"] : [],
    ...tokenProvider.literals.some((name) => name === id) ? ["api-token"] : [],
    ...id === "posthog" ? ["personal-api-key"] : []
  ],
  targets: adapter.kinds
}))

/**
 * Searches only the operation set visible to the caller.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function search(query = "", allowed?: ReadonlySet<string>) {
  const words = query.toLowerCase().split(/\s+/)

  return operations.filter((item) => {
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
export const describe = Effect.fnUntraced(function*(name: string, allowed?: ReadonlySet<string>) {
  const operation = registered.get(name)

  if (!operation || allowed && !allowed.has(name)) return yield* reject("Missing")

  const schema = Schema.decodeUnknownSync(Schema.JsonObject)

  return {
    name,
    input: schema(Schema.toJsonSchemaDocument(operation.input)),
    output: schema(Schema.toJsonSchemaDocument(operation.output))
  }
})
