/**
 * The one mapping from domain failures to the typed HTTP errors in `@envoyos/sdk/Errors`. Known failures become
 * declared error classes, which `HttpApiBuilder` encodes with their status. Everything else dies, so Ingress reports
 * and logs it once and answers 503.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AIError } from "@envoyos/ai/Errors"
import { Conflict as RegistryConflict } from "@envoyos/applications/Registry"
import { EventError } from "@envoyos/events/Events"
import { IntegrationError } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Contract"
import { WebhookError } from "@envoyos/integrations/webhooks/Endpoints"
import { RecoveryError } from "@envoyos/recovery/RecoveryPoint"
import {
  Budget,
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Malformed,
  Missing,
  PayloadTooLarge,
  QuotaExceeded,
  RateLimited,
  Reauthorize,
  StaleRelease,
  Unauthorized,
  Unavailable,
  UploadRejected
} from "@envoyos/sdk/Errors"
import { EmbeddingError } from "@envoyos/search/Embedder"
import { SearchError } from "@envoyos/search/Providers"
import { SettingsError } from "@envoyos/settings/Settings"
import { UploadError } from "@envoyos/storage/Contract"
import { MigrationError } from "@envoyos/storage/maintenance/Migration"
import { JobError } from "@envoyos/workflows/Jobs"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { absurd, Effect, Schema, SchemaAST } from "effect"
import { HttpServerError, HttpServerResponse } from "effect/http"

import { InstallationConflict } from "../../modules/workspace/Installation.ts"
import { QuotaConflict } from "../../modules/workspace/Workloads.ts"
import { RequestId } from "./RequestId.ts"

const wire = [
  Invalid,
  Unauthorized,
  Forbidden,
  FreshSignInRequired,
  Reauthorize,
  Missing,
  Conflict,
  UploadRejected,
  StaleRelease,
  PayloadTooLarge,
  QuotaExceeded,
  Budget,
  RateLimited,
  Malformed,
  Unavailable
] as const

/**
 * Any typed HTTP error from `@envoyos/sdk/Errors`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Wire = InstanceType<typeof wire[number]>

const isWire = <E>(error: E): error is Extract<E, Wire> => wire.some((declared) => error instanceof declared)

/**
 * Keeps the failures `map` recognizes and turns every other failure into a defect, so Ingress reports and logs it
 * once and answers `503 Unavailable`. An sdk error that the effect already fails with keeps its own type, so an
 * endpoint declares only the classes its handler can raise. Combine mappers with `??`. Start with
 * {@link passthrough} only when the effect's error type is too wide to name those classes.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const declare =
  <W extends Wire>(map: (error: unknown) => W | undefined) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, W | Extract<E, Wire>, R> =>
    Effect.catch(effect, (error): Effect.Effect<never, W | Extract<E, Wire>> => {
      if (isWire(error)) return Effect.fail(error)

      const declared = map(error)

      return declared === undefined ? Effect.die(error) : Effect.fail(declared)
    })

/**
 * Answers a typed HTTP error on a route outside the `HttpApi` groups the way `HttpApiBuilder` would: the body is the
 * class's encoded form with the request ID, and the status is its `httpApiStatus` annotation. `RateLimited` also sets
 * `retry-after`. A value that does not encode dies, so Ingress reports it and answers 503.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const respond = Effect.fnUntraced(function*(error: Wire, requestId: string) {
  for (const declared of wire) {
    if (!(error instanceof declared)) continue

    const encoded = yield* Effect.orDie(Schema.encodeUnknownEffect(declared)(error))
    const status = SchemaAST.resolve(declared.ast)?.httpApiStatus
    if (typeof status !== "number") return yield* Effect.die(error)

    const retry = error instanceof RateLimited && error.retryAfter !== undefined
      ? { "retry-after": String(error.retryAfter) }
      : undefined

    return HttpServerResponse.jsonUnsafe({ ...encoded, requestId }, { status, headers: retry })
  }

  return yield* Effect.die(error)
})

/**
 * Answers every sdk error a route outside the `HttpApi` groups fails with through {@link respond}, with the request
 * ID Ingress assigned. Every other failure dies, so Ingress reports it once and answers 503.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const answer = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A | HttpServerResponse.HttpServerResponse, never, R> =>
  Effect.catch(effect, (error) =>
    Effect.gen(function*() {
      const declared = passthrough(error)
      if (declared === undefined) return yield* Effect.die(error)

      return yield* respond(declared, yield* RequestId)
    }))

/**
 * Maps a body read past the limit Ingress or the middleware set to `PayloadTooLarge`, which covers chunked requests
 * that declared no length.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const tooLarge = (error: unknown) =>
  HttpServerError.isHttpServerError(error) && error.reason._tag === "RequestParseError" &&
    error.reason.reason === "BodyTooLarge"
    ? new PayloadTooLarge()
    : undefined

/**
 * Keeps an sdk error unchanged, since core fails with those classes directly. A body read past the limit Ingress set
 * becomes `PayloadTooLarge`, which covers chunked requests that declared no length.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const passthrough = (error: unknown): Wire | undefined => {
  for (const declared of wire) {
    if (error instanceof declared) return error
  }

  return tooLarge(error)
}

/**
 * Maps the shared reason vocabulary of `JobError`, `EventError` and `ScheduleError`.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const job = (error: unknown) => {
  if (!(error instanceof JobError || error instanceof EventError || error instanceof ScheduleError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Denied":
      return new Forbidden()
    case "Missing":
      return new Missing()
    case "Busy":
      return new Unavailable()
    case "Conflict":
    case "Expired":
      return new Conflict()
    default:
      return absurd<never>(error)
  }
}

/**
 * Maps installation registry conflicts and storage placement moves. A failed integrity check during a move dies,
 * so the owner sees it in the error report.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const registry = (error: unknown) => {
  if (error instanceof RegistryConflict) return new Conflict()
  if (!(error instanceof MigrationError)) return undefined

  switch (error.reason) {
    case "Conflict":
    case "Expired":
      return new Conflict()
    case "InvalidLocation":
      return new Invalid()
    case "Integrity":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps upload failures. A file too large to scan answers like any oversized body.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const upload = (error: unknown) => {
  if (!(error instanceof UploadError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "QuotaExceeded":
      return new QuotaExceeded()
    case "Unscannable":
      return new PayloadTooLarge()
    case "Conflict":
      return new Conflict()
    case "Incomplete":
    case "Integrity":
    case "Rejected":
      return new UploadRejected({ reason: error.reason })
    default:
      return absurd<never>(error.reason)
  }
}

const limited = (retryAfter: number | undefined) =>
  new RateLimited(retryAfter === undefined ? {} : { retryAfter: Math.min(Math.max(retryAfter, 1), 3600) })

/**
 * Maps integration and provider failures. Every reason that means the account must be connected again answers
 * `Reauthorize`, never `Unauthorized`, so a provider refusal never signs the owner out. An unknown outcome dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const integration = (error: unknown) => {
  if (error instanceof ProviderError) {
    switch (error.reason) {
      case "Invalid":
        return new Invalid()
      case "Denied":
        return new Forbidden()
      case "Unauthorized":
        return new Reauthorize()
      case "Missing":
        return new Missing()
      case "Limited":
        return limited(error.retryAfter)
      case "Temporary":
        return new Unavailable()
      case "Rejected":
        return new Malformed()
      case "Unknown":
        return undefined
      default:
        return absurd<never>(error.reason)
    }
  }

  if (!(error instanceof IntegrationError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Missing":
      return new Missing()
    case "Conflict":
    case "IdentityChanged":
      return new Conflict()
    case "Denied":
      return new Forbidden()
    case "Reauthorize":
    case "UnsupportedScope":
      return new Reauthorize()
    case "Limited":
      return limited(error.retryAfter)
    case "Unavailable":
      return new Unavailable()
    case "Unknown":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps AI gateway failures. A budget refusal keeps its constraint, and a profile without a price answers `Budget`
 * because the call cannot be priced. An unknown outcome dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const ai = (error: unknown) => {
  if (!(error instanceof AIError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Denied":
      return new Forbidden()
    case "Budget":
      return new Budget(error.constraint === undefined ? {} : { constraint: error.constraint })
    case "Unpriced":
      return new Budget()
    case "Malformed":
      return new Malformed()
    case "Limited":
      return new RateLimited()
    case "Conflict":
      return new Conflict()
    case "Unavailable":
    case "Interrupted":
      return new Unavailable()
    case "Unknown":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps settings failures and the workspace quota and installation conflicts. A corrupt stored value dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const settings = (error: unknown) => {
  if (error instanceof QuotaConflict || error instanceof InstallationConflict) return new Conflict()
  if (!(error instanceof SettingsError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Conflict":
      return new Conflict()
    case "Corrupt":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps search failures. A busy index answers `Unavailable` so the client retries.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const search = (error: unknown) => {
  if (!(error instanceof SearchError)) return undefined

  switch (error.reason) {
    case "InvalidProvider":
    case "InvalidRecord":
    case "InvalidPage":
    case "UnknownModel":
      return new Invalid()
    case "Incomplete":
    case "RegistryChanged":
      return new Conflict()
    case "Busy":
      return new Unavailable()
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps search embedding failures. A transient one answers its own retryable error, and one that points at the
 * `system/search-embedding` binding answers `Invalid` or `Malformed`.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const embedding = (error: unknown) => {
  if (!(error instanceof EmbeddingError)) return undefined

  switch (error.reason) {
    case "Budget":
      return new Budget()
    case "Limited":
      return new RateLimited()
    case "Unavailable":
      return new Unavailable()
    case "Malformed":
      return new Malformed()
    case "Invalid":
      return new Invalid()
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps webhook endpoint failures.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const webhook = (error: unknown) => {
  if (!(error instanceof WebhookError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Missing":
      return new Missing()
    case "Conflict":
      return new Conflict()
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps recovery failures. A state that no longer allows the step answers `Conflict`. A bad signature or an unusable
 * archive dies, so the owner sees it in the error report.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const recovery = (error: unknown) => {
  if (!(error instanceof RecoveryError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Conflict":
    case "Incomplete":
    case "Isolation":
    case "Release":
    case "Review":
      return new Conflict()
    case "Signature":
    case "Archive":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}
