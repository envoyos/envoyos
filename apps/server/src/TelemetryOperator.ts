/**
 * Local observability commands use the same bounded readers and audited actions as Console.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid } from "@envoyos/api/Contract"
import type { Database } from "@envoyos/database/Database"
import type { Principal } from "@envoyos/integrations/Authority"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import * as Registry from "@envoyos/telemetry/incidents/Registry"
import * as Diagnostics from "@envoyos/telemetry/operations/Diagnostics"
import * as Summaries from "@envoyos/telemetry/operations/Summaries"
import { Config, Console, Effect, type FileSystem, Option } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { randomUUID } from "node:crypto"

import { traceTree } from "./modules/telemetry/TraceTree.ts"

type Owner = <A, E>(
  work: (id: string, apps: ReadonlyArray<string>) => Effect.Effect<A, E, Database>,
  format?: (value: A) => string
) => Effect.Effect<void, string, FileSystem.FileSystem>

const id = Argument.String("id").pipe(Argument.withSchema(uuid))

const window = Flag.Literals("since", Telemetry.window.literals)

const since = window.pipe(Flag.withDefault("15m" as const))

const filters = {
  app: Flag.String("app").pipe(Flag.withSchema(Telemetry.application), Flag.optional),
  level: Flag.Literals("level", Telemetry.level.literals).pipe(Flag.optional),
  since
}

const selection = (
  options: { app: Option.Option<string>; level: Option.Option<typeof Telemetry.level.Type> }
) => ({ kind: "logs", app: Option.getOrUndefined(options.app), level: Option.getOrUndefined(options.level) } as const)

const principal = (owner: string, apps: ReadonlyArray<string>): Principal => ({
  owner,
  apps,
  fresh: true,
  trace: randomUUID()
})

/**
 * Inject the operator's enrolled-owner check and scoped database runtime.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const telemetryCommands = (asOwner: Owner) => {
  const summary = (name: string, panel: typeof Telemetry.panel.Type) =>
    Command.make(name, { since }, ({ since }) => asOwner((_, apps) => Summaries.read(apps, panel, since)))

  const telemetry = Command.make("telemetry").pipe(Command.withSubcommands([
    summary("status", "overview"),
    summary("health", "health"),
    summary("storage", "storage"),
    Command.make("retention", {}, () => asOwner(() => Effect.gen(function*() {
      const hosted = yield* Config.option(Config.String("ENVOYOS_AXIOM_DOMAIN"))

      return Option.isSome(hosted)
        ? { source: "axiom", retention: "See dataset settings" }
        : { source: "bundled defaults", logsDays: 7, tracesDays: 7, metricsDays: 14 }
    }))),
    Command.make("doctor", {}, () => asOwner((_, apps) =>
      Effect.forEach(
        Telemetry.panel.literals,
        (panel) =>
          Summaries.read(apps, panel).pipe(
            Effect.map(({ panel, scope, freshness, collectedAt }) => ({ panel, scope, freshness, collectedAt }))
          ),
        { concurrency: 2 }
      )
    ))
  ]))

  const metrics = Command.make("metrics").pipe(Command.withSubcommands([
    ...Telemetry.panel.literals.map((name) => summary(name, name)),
    summary("workers", "workflows")
  ]))

  const logs = Command.make("logs").pipe(Command.withSubcommands([
    Command.make("search", filters, (options) => asOwner(() => Diagnostics.read(selection(options), options.since))),
    Command.make(
      "tail",
      { ...filters, follow: Flag.Boolean("follow").pipe(Flag.withDefault(false)) },
      (options) => asOwner(() => Effect.gen(function*() {
        let result = yield* Diagnostics.read(selection(options), options.since)

        if (!options.follow) return result

        let cursor = -1

        while (true) {
          for (const row of [...result.rows].reverse()) {
            if (row.at > cursor) yield* Console.log(JSON.stringify(row))
          }

          cursor = Math.max(cursor, ...result.rows.map((row) => row.at))

          yield* Effect.sleep("5 seconds")

          result = yield* Diagnostics.read(selection(options), "5m")
        }
      }))
    )
  ]))

  const traces = Command.make("traces").pipe(Command.withSubcommands([
    Command.make(
      "inspect",
      {
        id: Argument.String("trace").pipe(Argument.withSchema(Telemetry.traceId)),
        tree: Flag.Boolean("tree").pipe(Flag.withDefault(false)),
        since: window.pipe(Flag.withDefault("24h" as const))
      },
      ({ id, since, tree }) =>
        asOwner(() => Diagnostics.read({ kind: "trace", id }, since), tree ? traceTree : undefined)
    ),
    ...Telemetry.search.literals.map((mode) =>
      Command.make(mode, { since }, ({ since }) => asOwner(() => Diagnostics.read({ kind: "search", mode }, since)))
    )
  ]))

  const incidents = Command.make("incidents").pipe(Command.withSubcommands([
    Command.make(
      "list",
      { active: Flag.Boolean("active").pipe(Flag.withDefault(false)) },
      ({ active }) => asOwner(() => Registry.list(active))
    ),
    Command.make("inspect", { id }, ({ id }) => asOwner(() => Registry.inspect(id))),
    ...(["acknowledge", "resolve"] as const).map((kind) =>
      Command.make(
        kind,
        { id },
        ({ id }) => asOwner((owner, apps) => Registry.change(principal(owner, apps), id, { kind }))
      )
    ),
    Command.make(
      "note",
      { id, body: Argument.String("body").pipe(Argument.withSchema(Telemetry.note)) },
      ({ id, body }) => asOwner((owner, apps) => Registry.change(principal(owner, apps), id, { kind: "note", body }))
    ),
    Command.make(
      "silence",
      { id, minutes: Flag.Int("minutes").pipe(Flag.withSchema(Telemetry.silence)) },
      ({ id, minutes }) =>
        asOwner((owner, apps) => Registry.change(principal(owner, apps), id, { kind: "silence", minutes }))
    )
  ]))

  return [telemetry, metrics, logs, traces, incidents] as const
}
