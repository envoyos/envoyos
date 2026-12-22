/**
 * Operator command that runs the retention sweep.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect } from "effect"
import { Command, Flag } from "effect/cli"

import { sweep } from "../modules/retention/Retention.ts"
import { targets } from "../modules/retention/Targets.ts"
import { print } from "./Owner.ts"

/**
 * The `retention` command group.
 *
 * @internal
 */
export const retention = Command.make("retention").pipe(Command.withSubcommands([
  Command.make(
    "run",
    { dryRun: Flag.Boolean("dry-run").pipe(Flag.withDefault(false)) },
    ({ dryRun }) =>
      print(
        sweep(targets, { dryRun }).pipe(Effect.provide(StorageProvider.layer))
      )
  )
]))
