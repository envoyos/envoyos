/**
 * Runs operator commands as the installed owner and prints their results.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AIError } from "@envoyos/ai/Errors"
import { Conflict } from "@envoyos/applications/Registry"
import { ReleaseError } from "@envoyos/applications/Release"
import { Database, withTransaction } from "@envoyos/database/Database"
import { EventError } from "@envoyos/events/Events"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import * as Webhooks from "@envoyos/integrations/webhooks/Endpoints"
import { Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { JobError } from "@envoyos/workflows/Jobs"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { isNull } from "drizzle-orm"
import { Clock, Console, Effect, Layer } from "effect"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../config/ServerConfig.ts"
import { OperatorError } from "../modules/system/OperatorError.ts"
import { passthrough } from "../platform/http/Failure.ts"

const owned = Layer.mergeAll(Database.layer, Credentials.optionalLayer)

// Commands see only the database and credentials, so the command types need not name the SQL client services.
const services: Layer.Layer<Database | Credentials, Layer.Error<typeof owned>, Layer.Services<typeof owned>> = owned

/**
 * Runs one command with the database and credentials and prints its value as JSON. A domain refusal prints its
 * reason code; any other failure prints `Failed`.
 *
 * @internal
 */
export const print = <A, E, R>(work: Effect.Effect<A, E, R>, format?: (value: A) => string) =>
  work.pipe(
    Effect.provide(services),
    Effect.mapError((error) => {
      if (
        error instanceof JobError || error instanceof EventError || error instanceof ScheduleError ||
        error instanceof AIError || error instanceof IntegrationError || error instanceof Webhooks.WebhookError ||
        error instanceof ReleaseError
      ) return new OperatorError({ reason: "Refused", code: error.reason })

      if (error instanceof Conflict) return new OperatorError({ reason: "Refused", code: error._tag })

      const declared = passthrough(error)
      if (declared) return new OperatorError({ reason: "Refused", code: declared._tag })

      return new OperatorError({ reason: "Failed" })
    }),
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
  asOwner((owner, apps) => work({ owner, apps, fresh: true, trace: randomUUID() }))
