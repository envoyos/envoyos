/**
 * Operator commands for resuming rebuilds and changing the active model.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Console, Effect } from "effect"
import { Command, Flag } from "effect/cli"

import { initialModel } from "./Embeddings.ts"
import { syncExternal } from "./External.ts"
import { type Provider, SearchError } from "./Providers.ts"
import { activate, diagnostics, rebuild } from "./Rebuild.ts"

const show = <A, E>(effect: Effect.Effect<A, E, Database>) =>
  effect.pipe(
    Effect.provide(Database.layer),
    Effect.tapCause((cause) => Effect.logError("Search command failed", cause)),
    Effect.mapError((e) => e instanceof SearchError ? "Search: " + e.reason : "Search operation failed"),
    Effect.flatMap((value) => Console.log(JSON.stringify(value)))
  )

/**
 * Operator commands for inspecting index health, resuming rebuilds and activating a model.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const searchCommand = <E>(sources: Effect.Effect<ReadonlyArray<Provider>, E, Database>) =>
  Command.make("search").pipe(Command.withSubcommands([
    Command.make("sync", {}, () => show(syncExternal())),
    Command.make("status", {}, () => show(diagnostics())),
    Command.make(
      "rebuild",
      {
        model: Flag.String("model").pipe(Flag.withDefault(initialModel)),
        batch: Flag.Int("batch").pipe(Flag.withDefault(50)),
        restart: Flag.Boolean("restart").pipe(
          Flag.withDefault(false),
          Flag.withDescription("Discard the model cursor and rebuild from the first provider")
        ),
        steps: Flag.Int("steps").pipe(Flag.withDefault(100))
      },
      (input) =>
        show(
          sources.pipe(
            Effect.flatMap((providers) => rebuild(providers, input.model, input.batch, input.steps, input.restart))
          )
        )
    ),
    Command.make("activate", { model: Flag.String("model") }, (input) => show(activate(input.model)))
  ]))
