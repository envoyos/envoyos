/**
 * Turns the failures of the setup steps into the errors their endpoints declare, with a sentence the owner can act on.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { StagedStep } from "@envoyos/protocol/Setup"
import { stepProviders } from "@envoyos/protocol/Setup"
import {
  Budget,
  Conflict,
  Forbidden,
  Invalid,
  Malformed,
  Missing,
  RateLimited,
  Reauthorize,
  Unavailable
} from "@envoyos/sdk/Errors"
import { Effect } from "effect"

import { describeFailure } from "../../config/ProviderBatch.ts"
import { ProviderCheckError } from "../../config/ProviderCheckError.ts"
import * as AIFailure from "../ai/Failure.ts"
import * as IntegrationsFailure from "../integrations/Failure.ts"
import * as SystemFailure from "../system/Failure.ts"
import * as WorkspaceFailure from "../workspace/Failure.ts"

const shared = [Invalid, Missing, Conflict, RateLimited, Unavailable, Forbidden] as const
const model = [...shared, Budget, Malformed, Reauthorize] as const

const only =
  <W>(classes: ReadonlyArray<abstract new(...args: never) => W>, map: (error: unknown) => unknown) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, W, R> => {
    const declared = (error: unknown): error is W => classes.some((type) => error instanceof type)

    return Effect.catch(effect, (error): Effect.Effect<never, W> => {
      if (declared(error)) return Effect.fail(error)

      const mapped = map(error)

      // Ingress reports a defect once and answers 503.
      return declared(mapped) ? Effect.fail(mapped) : Effect.die(error)
    })
  }

const domain = (error: unknown) => WorkspaceFailure.settings(error) ?? SystemFailure.registry(error)

/**
 * Keeps the errors every setup endpoint declares.
 *
 * @internal
 */
export const setup = only<InstanceType<typeof shared[number]>>(shared, domain)

/**
 * Keeps the errors of the endpoints that open a stored credential or call a model provider.
 *
 * @internal
 */
export const intelligence = only<InstanceType<typeof model[number]>>(
  model,
  (error) => AIFailure.ai(error) ?? IntegrationsFailure.integration(error) ?? domain(error)
)

/**
 * The declared error for a provider test that failed. `field` is the input the owner should look at.
 *
 * @internal
 */
export const refused = (step: typeof StagedStep.Type, field: string) => (error: unknown) => {
  const reason = error instanceof ProviderCheckError ? error.reason : "Unreachable"
  const { message } = describeFailure(stepProviders[step], reason)

  return reason === "Unreachable" ? new Unavailable({ detail: message }) : new Invalid({ field, detail: message })
}
