/**
 * Operator commands for storage repair, migration and recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Uuid } from "@envoyos/sdk/Identifiers"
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
      Uuid
    ])
  )
)
const apply = Flag.Boolean("apply").pipe(Flag.withDefault(false))
const days = Flag.Int("older-than-days").pipe(
  Flag.withDefault(0),
  Flag.withSchema(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
)
const destination = Flag.String("to")
const id = Flag.String("move").pipe(Flag.withSchema(Uuid))

/**
 * A storage maintenance task failed. `reason` is the task's own failure reason when it has one, and `blob` names the
 * object it stopped at.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class MaintenanceError extends Schema.TaggedError<MaintenanceError>()("MaintenanceError", {
  reason: Schema.String,
  blob: Schema.optional(Schema.String)
}) {
  override get message(): string {
    return "Storage maintenance failed: " + this.reason + (this.blob === undefined ? "" : " (blob " + this.blob + ")")
  }
}

const show = <A, E>(task: Effect.Effect<A, E, Database | StorageProvider>) =>
  task.pipe(
    Effect.mapError((error) =>
      error instanceof Error && "reason" in error && typeof error.reason === "string"
        ? new MaintenanceError({
          reason: error.reason,
          ...("blob" in error && typeof error.blob === "string" && { blob: error.blob })
        })
        : new MaintenanceError({ reason: "Unknown" })
    ),
    Effect.flatMap((value) => Console.log(JSON.stringify(value)))
  )

/**
 * Operator commands for object reconciliation and storage relocation.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const storage = Command.make("storage").pipe(
  Command.withSubcommands([
    Command.make("verify", { app: Flag.optional(app) }, ({ app }) => show(verifyFiles(Option.getOrUndefined(app)))),
    Command.make("history", { app }, (input) => show(history(input.app))),
    Command.make("reconcile", { app }, (input) => show(reconcile(input.app))),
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
  ]),
  Command.provide(Layer.merge(Database.layer, StorageProvider.layer))
)
