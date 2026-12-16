/**
 * Operator commands for storage repair, migration and recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Console, Effect, Layer, Option, Schema } from "effect"
import { Command, Flag } from "effect/cli"

import { StorageProvider } from "../provider/StorageProvider.ts"
import { history, migrate, switchLocation } from "./Migration.ts"
import { reconcile } from "./Reconciliation.ts"
import { verifyFiles } from "./Verification.ts"

const app = Flag.String("app").pipe(
  Flag.withSchema(
    Schema.Union([
      Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,62}$/)),
      Schema.String.check(Schema.isUUID())
    ])
  )
)
const apply = Flag.Boolean("apply").pipe(Flag.withDefault(false))
const days = Flag.Int("older-than-days").pipe(
  Flag.withDefault(0),
  Flag.withSchema(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
)
const destination = Flag.String("to")
const id = Flag.String("move").pipe(Flag.withSchema(Schema.String.check(Schema.isUUID())))
const services = Layer.merge(Database.layer, StorageProvider.layer)
const show = <A, E>(task: Effect.Effect<A, E, Database | StorageProvider>) =>
  task.pipe(
    Effect.mapError((error) =>
      error instanceof Error && "reason" in error && typeof error.reason === "string"
        ? "Storage maintenance failed: " + error.reason +
          ("blob" in error && typeof error.blob === "string" ? " (blob " + error.blob + ")" : "")
        : "Storage maintenance failed"
    ),
    Effect.provide(services),
    Effect.flatMap((value) => Console.log(JSON.stringify(value)))
  )

/**
 * Operator commands for object reconciliation and storage relocation.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const storage = Command.make("storage").pipe(Command.withSubcommands([
  Command.make("verify", { app: Flag.optional(app) }, ({ app }) => show(verifyFiles(Option.getOrUndefined(app)))),
  Command.make("history", { app }, (input) => show(history(input.app))),
  Command.make("reconcile", { app, apply }, (input) => show(reconcile(input.app, input.apply))),
  Command.make(
    "migrate",
    { app, destination, days, apply },
    (input) => show(migrate(input.app, input.destination, input.days, input.apply))
  ),
  Command.make(
    "rollback",
    { id, apply },
    (input) =>
      show(
        switchLocation(input.id, true, input.apply).pipe(Effect.as({ move: input.id, applied: input.apply }))
      )
  )
]))
