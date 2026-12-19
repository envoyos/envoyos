/**
 * Immutable provider catalogue and validated execution boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { type Credential, type Operation, ProviderError } from "./Contract.ts"
import { nextPage } from "./Discovery.ts"
import { compiled, sendRoute } from "./OpenApi.ts"
import { adapters } from "./Registry.ts"
import { send } from "./Transport.ts"

export { type Credential, type Operation, ProviderError } from "./Contract.ts"
export { discover, identify } from "./Discovery.ts"

/**
 * Server-authored operation descriptions and permission requirements.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = Object.values(adapters).flatMap((adapter) => adapter.operations)

/**
 * Server-side lookup shared by grants, discovery and execution.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const registered: ReadonlyMap<string, Operation> = new Map(operations.map((item) => [item.name, item]))

if (registered.size !== operations.length) {
  throw new Error("Duplicate provider operation")
}

/**
 * Validates a caller's input before charging rate budgets or requesting approval.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validate = Effect.fn("Provider.validate")(function*(operation: Operation, input: unknown) {
  if (registered.get(operation.name) !== operation && !compiled.has(operation)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  if (!Schema.is(Schema.JsonObject)(input)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  return yield* Schema.decodeUnknownEffect(operation.input, { onExcessProperty: "error" })(input).pipe(
    Effect.mapError(() => new ProviderError({ reason: "Invalid" }))
  )
})

const secret =
  /^(?:token|secret|access_token|refresh_token|api_token|personal_api_key|secret_api_token|api_key|client_secret|authorization|password|private_key|access_key|secret_key|webhook_secret|share_token|public_token)$/i

function sanitize(value: Schema.Json): Schema.Json {
  if (Array.isArray(value)) {
    return value.map(sanitize)
  }

  if (value === null || typeof value !== "object") {
    return value
  }

  const result: Record<string, Schema.Json> = Object.create(null)

  for (const [key, field] of Object.entries(value)) {
    if (!secret.test(key)) {
      result[key] = sanitize(field)
    }
  }

  return result
}

/**
 * Sends an authenticated request only to the saved target. Revalidate the grant immediately before calling.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const execute = Effect.fn("Provider.execute")(
  function*(operation: Operation, choice: Credential & { target: string; input: unknown; cursor?: string | null }) {
    const input = yield* validate(operation, choice.input)
    const { target, cursor } = choice

    if (operation.provider === "openapi") {
      const route = compiled.get(operation)
      if (!route || cursor) return yield* new ProviderError({ reason: "Invalid" })
      return { data: sanitize(yield* sendRoute(operation, route, choice, target, input)), next: null }
    }

    if (!adapters[operation.provider].validTarget(target, operation.target)) {
      return yield* new ProviderError({ reason: "Invalid" })
    }

    if (
      cursor &&
      (!operation.paged || cursor.length > 2048 || operation.provider === "posthog" && !/^\d{1,12}$/.test(cursor))
    ) {
      return yield* new ProviderError({ reason: "Invalid" })
    }

    const request = operation.request(target, input)
    const query = cursor
      ? { ...request.query, [operation.provider === "google" ? "pageToken" : "offset"]: cursor }
      : request.query

    const response = yield* send(
      operation.provider,
      choice,
      operation.host,
      { ...request, ...query && { query } },
      operation.risk !== "read",
      operation.timeout
    )

    const next = operation.paged ? yield* nextPage(operation.provider, response, cursor) : null

    if (!Schema.is(operation.output)(response)) {
      return yield* new ProviderError({ reason: operation.risk === "read" ? "Rejected" : "Unknown" })
    }

    if (operation.paged) {
      const { next: _next, previous: _previous, nextPageToken: _token, ...page } = response

      return { data: sanitize(page), next }
    }

    return { data: sanitize(response), next }
  }
)
