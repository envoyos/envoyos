/**
 * Operator commands for the projection rebuild, external sync and the search embedding models.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import { Privacy } from "@envoyos/protocol/ai/Profiles"
import { Console, Effect } from "effect"
import { Command, Flag } from "effect/cli"

import { EmbeddingError } from "./Embedder.ts"
import { syncExternal } from "./External.ts"
import { activate, add, coverage, retry } from "./Models.ts"
import { type Provider, SearchError } from "./Providers.ts"
import { diagnostics, rebuild } from "./Rebuild.ts"

const show = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.tapCause((cause) => Effect.logError("Search command failed", cause)),
    Effect.mapError((e) =>
      e instanceof SearchError
        ? "Search: " + e.reason
        : e instanceof EmbeddingError
        ? "Embedding: " + e.reason
        : "Search operation failed"
    ),
    Effect.flatMap((value) => Console.log(JSON.stringify(value)))
  )

/**
 * Operator commands: `status`, `sync`, `rebuild` of the document projection, `models` with their coverage, and
 * `model add`, `model activate` and `model retry`. The caller provides `Database` and the `Embedder`.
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
        batch: Flag.Int("batch").pipe(Flag.withDefault(50)),
        restart: Flag.Boolean("restart").pipe(
          Flag.withDefault(false),
          Flag.withDescription("Discard the projection cursor and rebuild from the first provider")
        ),
        steps: Flag.Int("steps").pipe(Flag.withDefault(100))
      },
      (input) =>
        show(sources.pipe(Effect.flatMap((providers) => rebuild(providers, input.batch, input.steps, input.restart))))
    ),
    Command.make("models", {}, () => show(coverage())),
    Command.make("model").pipe(Command.withSubcommands([
      Command.make(
        "add",
        {
          privacy: Flag.Literals("privacy", Privacy.literals).pipe(
            Flag.withDefault("confidential"),
            Flag.withDescription("Privacy class of the indexed content. Anything but private may leave this machine")
          )
        },
        (input) => show(add(input.privacy))
      ),
      Command.make("activate", { key: Flag.String("key") }, (input) => show(activate(input.key))),
      Command.make("retry", { key: Flag.String("key") }, (input) => show(retry(input.key)))
    ]))
  ]))
