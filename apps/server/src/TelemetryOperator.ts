/**
 * Local observability commands use the same bounded readers as Console.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import * as Summaries from "@envoyos/operations/Summaries"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Console, Effect, type FileSystem, Option } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import type { HttpClient } from "effect/http"

import { TelemetrySettings } from "./config/TelemetrySettings.ts"
import type { OperatorError } from "./modules/system/OperatorError.ts"
import { traceTree } from "./modules/telemetry/TraceTree.ts"

type Owner = <A, E, R>(
  work: (id: OwnerId, apps: ReadonlyArray<string>) => Effect.Effect<A, E, R>,
  format?: (value: A) => string
) => Effect.Effect<
  void,
  OperatorError,
  Exclude<R, Database | Credentials> | FileSystem.FileSystem | HttpClient.HttpClient
>

const window = Flag.Literals("since", Telemetry.TimeWindow.literals)

const since = window.pipe(Flag.withDefault("15m" as const))

const filters = {
  app: Flag.String("app").pipe(Flag.withSchema(Telemetry.Application), Flag.optional),
  level: Flag.Literals("level", Telemetry.Level.literals).pipe(Flag.optional),
  since
}

const selection = (
  options: { app: Option.Option<string>; level: Option.Option<typeof Telemetry.Level.Type> }
) => ({ kind: "logs", app: Option.getOrUndefined(options.app), level: Option.getOrUndefined(options.level) } as const)

interface Cursor {
  readonly at: number
  readonly seen: ReadonlyMap<string, number>
}

/**
 * Turns one page of log rows into new output lines, skipping rows the previous cursor printed, and reports a gap.
 * @internal
 */
export function logPage(rows: typeof Telemetry.Records.Type["rows"], previous: Cursor = { at: -1, seen: new Map() }) {
  const lines: Array<string> = []
  const at = Math.max(previous.at, ...rows.map((row) => row.at))
  const seen = new Map(at === previous.at ? previous.seen : [])
  const remaining = new Map(previous.seen)

  // Providers can return several indistinguishable entries in the same millisecond.
  for (const row of [...rows].reverse()) {
    if (row.at < previous.at) continue

    const line = JSON.stringify(row)
    const count = remaining.get(line) ?? 0

    if (count > 0) {
      remaining.set(line, count - 1)
      continue
    }

    if (row.at === at) seen.set(line, (seen.get(line) ?? 0) + 1)
    lines.push(line)
  }

  const gap = previous.at >= 0 && rows.length >= 100 && lines.length > 0 && rows.every((row) => row.at >= previous.at)

  return { lines, gap, cursor: { at, seen } }
}

/**
 * Inject the operator's enrolled-owner check and scoped database runtime.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const telemetryCommands = (asOwner: Owner) => {
  const summary = (name: string, panel: typeof Telemetry.Panel.Type) =>
    Command.make(name, { since }, ({ since }) => asOwner((_, apps) => Summaries.read(apps, panel, since)))

  const telemetry = Command.make("telemetry").pipe(Command.withSubcommands([
    summary("status", "overview"),
    summary("health", "health"),
    summary("storage", "storage"),
    Command.make("retention", {}, () => asOwner(() => Effect.gen(function*() {
      const { hosted } = yield* TelemetrySettings

      return hosted
        ? { source: "axiom", retention: "See dataset settings" }
        : { source: "bundled defaults", logsDays: 7, tracesDays: 7, metricsDays: 14 }
    }))),
    Command.make("doctor", {}, () => asOwner((_, apps) =>
      Effect.forEach(
        Telemetry.Panel.literals,
        (panel) =>
          Summaries.read(apps, panel).pipe(
            Effect.map(({ panel, scope, freshness, collectedAt }) => ({ panel, scope, freshness, collectedAt }))
          ),
        { concurrency: 2 }
      )
    ))
  ]))

  const metrics = Command.make("metrics").pipe(Command.withSubcommands([
    ...Telemetry.Panel.literals.map((name) => summary(name, name)),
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

        let cursor: Cursor | undefined

        while (true) {
          const page = logPage(result.rows, cursor)
          if (page.gap) yield* Console.warn("Log page reached 100 entries. Some records may be missing.")

          for (const line of page.lines) yield* Console.log(line)
          cursor = page.cursor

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
        id: Argument.String("trace").pipe(Argument.withSchema(Telemetry.TraceId)),
        tree: Flag.Boolean("tree").pipe(Flag.withDefault(false)),
        since: window.pipe(Flag.withDefault("24h" as const))
      },
      ({ id, since, tree }) =>
        asOwner(() => Diagnostics.read({ kind: "trace", id }, since), tree ? traceTree : undefined)
    ),
    ...Telemetry.Search.literals.map((mode) =>
      Command.make(mode, { since }, ({ since }) => asOwner(() => Diagnostics.read({ kind: "search", mode }, since)))
    )
  ]))

  return [telemetry, metrics, logs, traces] as const
}
