/**
 * Reviewed HTTP operations. A binding owns the resource identity and an operation owns the request shape.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { tokenProvider } from "@envoyos/protocol/Integrations"
import { type Duration, type Redacted, Schema } from "effect"

/**
 * Safe failure categories for retries and reconciliation. Retry delays use seconds.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ProviderError extends Schema.TaggedError<ProviderError>()("ProviderError", {
  reason: Schema.Literals([
    "Invalid",
    "Denied",
    "Unauthorized",
    "Missing",
    "Limited",
    "Temporary",
    "Unknown",
    "Rejected"
  ]),
  retryAfter: Schema.optionalKey(Schema.Int)
}) {}

/**
 * A server-held credential and its pinned provider instance.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Credential {
  readonly oauth?: boolean
  readonly origin: string
  readonly token: Redacted.Redacted<string>
}

/**
 * Only server-authored adapters build routes. Extra query parameters cannot supply destinations.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Request {
  readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"
  readonly path: string
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>
  readonly body?: unknown
}

/**
 * Every provider a connection can belong to.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providers = ["openapi", "google", "posthog", "workspace", ...tokenProvider.literals] as const

/**
 * A reviewed operation shared by the explorer, authorization layer and executor.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Operation {
  readonly provider: typeof providers[number]
  readonly name: string
  readonly description: string
  readonly scopes: ReadonlyArray<string>
  readonly target: string
  readonly risk: "read" | "write" | "publish" | "delete"
  readonly input: Schema.Codec<Schema.JsonObject>
  readonly output: Schema.Codec<Schema.JsonObject>
  readonly paged: boolean
  readonly host: string
  /** How long the provider may take to answer. Defaults to 12 seconds. */
  readonly timeout?: Duration.Input
  readonly request: (target: string, input: Schema.JsonObject) => Request
}

/**
 * Binds the input decoder to the adapter at definition time.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function operation<Input extends Schema.JsonObject>(
  options: Omit<Operation, "input" | "request" | "output" | "paged"> & {
    input: Schema.Codec<Input>
    output?: Schema.Codec<Schema.JsonObject>
    paged?: boolean
    request: (target: string, input: Input) => Request
  }
): Operation {
  return {
    ...options,
    paged: options.paged ?? false,
    output: options.output ?? Schema.JsonObject,
    request: (target, input) => options.request(target, input as Input)
  }
}

/**
 * Opaque single path element. Embedded paths, dot segments and double escaping are invalid.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const identifier = Schema.NonEmptyString.check(
  Schema.isMaxLength(512),
  Schema.isPattern(/^[a-zA-Z0-9_@+~-][a-zA-Z0-9._@+~-]*$/)
)

/**
 * Short display text suitable for names and titles.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const title = Schema.NonEmptyString.check(Schema.isMaxLength(1024))

/**
 * UTC or offset-qualified timestamps for provider writes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const timestamp = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/),
  Schema.makeFilter((value) => Number.isFinite(Date.parse(value)))
)

/**
 * Optional page size shared by Google and PostHog.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const limit = Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))

/**
 * Standard Google page with an optional collection for the empty results case.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const items = Schema.Struct({ items: Schema.optionalKey(Schema.Array(Schema.JsonObject)) })

/**
 * Input contract for operations without caller-controlled fields.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const empty = Schema.Record(Schema.String, Schema.Never)
