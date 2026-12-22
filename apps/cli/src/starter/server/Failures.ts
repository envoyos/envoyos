/**
 * The generated `server/Failures.ts`: the rule every handler shares for declared failures and outages.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Failures.ts`, which passes declared failures through and answers the rest as Unavailable.
 * @internal
 */
export const failures = `import { AccessDenied } from "@envoyos/sdk/Access"
import { Conflict, Forbidden, Missing, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Schema } from "effect"

const declared = Schema.is(Schema.Union([Forbidden, Missing, Conflict]))

// Forbidden, Missing and Conflict reach the caller as they are, and a refused platform grant reads as Forbidden.
// Anything else is an outage: log it, then answer Unavailable without its details.
export const answer = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, Forbidden | Missing | Conflict | Unavailable, R> =>
  effect.pipe(
    Effect.catch((error) => {
      if (declared(error)) return Effect.fail<Forbidden | Missing | Conflict | Unavailable>(error)
      if (error instanceof AccessDenied) return Effect.fail(new Forbidden())

      return Effect.logError("Request failed", error).pipe(Effect.andThen(Effect.fail(new Unavailable())))
    })
  )
`
