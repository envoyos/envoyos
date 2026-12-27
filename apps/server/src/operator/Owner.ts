/**
 * Runs operator commands as the installed owner and prints their results.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, withTransaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import type { Principal } from "@envoyos/integrations/Authority"
import { Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { isNull } from "drizzle-orm"
import { Clock, Console, Effect, Layer, Predicate } from "effect"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../config/ServerConfig.ts"
import { OperatorError } from "../modules/system/OperatorError.ts"
import { passthrough } from "../platform/http/Failure.ts"

const owned = Layer.mergeAll(Database.layer, Credentials.optionalLayer)

// Commands see only the database and credentials, so the command types need not name the SQL client services.
const services: Layer.Layer<Database | Credentials, Layer.Error<typeof owned>, Layer.Services<typeof owned>> = owned

// Domain refusals whose reason is the code an operator acts on.
const reasoned: ReadonlySet<unknown> = new Set([
  "AIError",
  "EventError",
  "IntegrationError",
  "JobError",
  "ReleaseError",
  "ScheduleError",
  "WebhookError"
])

const text = (error: unknown, key: string) =>
  Predicate.hasProperty(error, key) && Predicate.isString(error[key]) ? error[key] : undefined

// Only fields Core writes for the owner travel: a reason literal, an owner-safe detail and the rejected field.
const refusal = (error: unknown): OperatorError => {
  if (Predicate.hasProperty(error, "_tag") && reasoned.has(error._tag)) {
    return new OperatorError({ code: text(error, "reason") ?? "Failed" })
  }

  const refused = Predicate.isTagged(error, "Conflict") ? error : passthrough(error)
  if (refused === undefined) return new OperatorError({ code: "Failed" })

  const reason = text(refused, "reason")
  const detail = text(refused, "detail")
  const field = text(refused, "field")

  return new OperatorError({
    code: refused._tag,
    ...reason !== undefined && { reason },
    ...detail !== undefined && { detail: detail.slice(0, 200) },
    ...field !== undefined && { field }
  })
}

/**
 * Runs one command with the database and credentials and prints its value as JSON. A failure becomes an
 * `OperatorError` that keeps the refusal's code, reason, detail and field; anything unexpected is `Failed`.
 *
 * @internal
 */
export const print = <A, E, R>(work: Effect.Effect<A, E, R>, format?: (value: A) => string) =>
  work.pipe(
    Effect.provide(services),
    Effect.mapError(refusal),
    Effect.flatMap((value) => Console.log(format ? format(value) : JSON.stringify(value)))
  )

/**
 * Runs a command as the installed owner, with the configured application IDs.
 *
 * @internal
 */
export const asOwner = <A, E, R>(
  work: (actor: OwnerId, apps: ReadonlyArray<string>) => Effect.Effect<A, E, R>,
  format?: (value: A) => string
) =>
  print(
    Effect.gen(function*() {
      const db = yield* Database
      const [actor] = yield* db.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))

      if (!actor) return yield* new Missing()

      const config = yield* serverConfig

      return yield* work(actor.id, config.apps.map((app) => app.id))
    }),
    format
  )

/**
 * Runs one command step as the owner in its own transaction, so a command can commit before remote work and
 * continue in another.
 *
 * @internal
 */
export const ownerTransact = (actor: OwnerId, apps: ReadonlyArray<string>) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    withTransaction(work).pipe(
      Effect.provideService(CurrentActor, { id: actor, kind: "owner", fresh: true }),
      Effect.provideService(RequestContext, { apps, now, origin: "local", traceId: randomUUID() })
    ))

/**
 * Runs a command as the owner in one transaction.
 *
 * @internal
 */
export const asOwnerTransaction = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  asOwner((actor, apps) => ownerTransact(actor, apps)(work))

/**
 * Runs a command as a fresh owner principal with a new trace ID.
 *
 * @internal
 */
export const withPrincipal = <A, E, R>(work: (principal: Principal) => Effect.Effect<A, E, R>) =>
  asOwner((owner, apps) => work({ owner, apps, fresh: true, attended: true, trace: randomUUID() }))
