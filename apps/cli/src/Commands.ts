/**
 * A paired terminal can inspect safe snapshots. Grant changes always require browser approval.
 * @stability unstable
 * @since 0.0.1
 */
import type { TerminalSubcommand } from "@envoyos/protocol/IdentityDevices"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Effect, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { contexts } from "./Contexts.ts"
import { CliUsage } from "./Failure.ts"
import { print } from "./Output.ts"
import { remote } from "./Remote.ts"

const json = Flag.Boolean("json").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Write compact JSON for scripts instead of a table.")
)
const target = {
  json,
  context: Flag.String("context").pipe(Flag.withDefault(""), Flag.withDescription("Use a named installation."))
}
const app = Flag.String("app").pipe(Flag.withDefault(""), Flag.withDescription("Only show this application."))
const period = {
  since: Flag.Literals("since", Telemetry.TimeWindow.literals).pipe(
    Flag.withDefault("15m" as const),
    Flag.withDescription("How far back to read.")
  )
}

const snapshot = Effect.fnUntraced(function*(
  settings: { readonly context: string; readonly json: boolean },
  command: typeof TerminalSubcommand.Type,
  options: object = {}
) {
  const api = yield* remote(settings.context)
  yield* print(yield* api.read(command, options), settings)
})

const read = (name: string, operation: typeof TerminalSubcommand.Type, description: string) =>
  Command.make(name, target, (flags) => snapshot(flags, operation)).pipe(Command.withDescription(description))

const name = Argument.String("name")
const origin = Argument.String("origin")
const context = Command.make("context").pipe(
  Command.withDescription("Choose a remote installation. Removing a name leaves its credential intact."),
  Command.withSubcommands([
    Command.make("list", { json }, (flags) => contexts.pipe(Effect.flatMap(({ current }) => print(current, flags))))
      .pipe(
        Command.withDescription("List saved installations and the active one.")
      ),
    Command.make("add", { name, origin, json }, (flags) => Effect.gen(function*() {
      const store = yield* contexts
      yield* print(yield* store.change("add", flags.name, flags.origin), flags)
    })).pipe(Command.withDescription("Save an HTTPS Home origin and make it active.")),
    ...(["use", "remove"] as const).map((operation) =>
      Command.make(operation, { name, json }, (flags) => Effect.gen(function*() {
        const store = yield* contexts
        yield* print(yield* store.change(operation, flags.name), flags)
      })).pipe(
        Command.withDescription(
          operation === "use" ? "Make a saved installation active." : "Forget a saved installation."
        )
      )
    )
  ])
)

const revocations = [
  ["clients", "revoke"],
  ["bindings", "binding-revoke"],
  ["invites", "cancel"],
  ["shares", "share-revoke"]
] as const
const grants = revocations.map(([resource, operation]) =>
  Command.make(resource).pipe(
    Command.withDescription("Inspect " + resource + " or prepare a revocation for browser confirmation."),
    Command.withSubcommands([
      read("list", resource, "List " + resource + "."),
      Command.make("revoke", { ...target, id: Argument.String("id") }, (flags) => Effect.gen(function*() {
        if (!Schema.is(Schema.String.check(Schema.isUUID()))(flags.id)) {
          return yield* new CliUsage({ message: "Invalid grant ID." })
        }

        const api = yield* remote(flags.context)
        const rows: ReadonlyArray<{ readonly id: string; readonly revision?: number }> = yield* api.read(resource)
        const grant = rows.find((row) => row.id === flags.id)
        if (!grant) return yield* new CliUsage({ message: "Unknown grant. Run envoyos " + resource + " list." })

        const link = new URL(api.auth)
        link.searchParams.set("revoke", operation)
        link.searchParams.set("id", flags.id)
        if (grant.revision !== undefined) link.searchParams.set("revision", String(grant.revision))

        yield* print({ status: "awaiting-confirmation", review: link.href }, flags)
      })).pipe(Command.withDescription("Print a link that asks the browser to confirm the revocation."))
    ])
  )
)

const logs = Command.make("logs", {
  ...target,
  ...period,
  app,
  level: Flag.Literals("level", Telemetry.Level.literals).pipe(
    Flag.withDefault(""),
    Flag.withDescription("Only show records at this level.")
  ),
  follow: Flag.Boolean("follow").pipe(Flag.withDefault(false), Flag.withDescription("Poll for new records."))
}, (flags) => Effect.gen(function*() {
  const api = yield* remote(flags.context)
  let previous = new Set<string>()

  while (true) {
    const rows = yield* api.read("logs", {
      app: flags.app || undefined,
      level: flags.level || undefined,
      since: flags.since
    })
    if (!flags.follow) return yield* print(rows, flags)

    const keys = rows.map((row) => JSON.stringify(row))
    const fresh = rows.filter((_, index) => !previous.has(keys[index]!))

    // Scripts read one JSON record per line. People read each batch of new records as one table.
    if (flags.json) yield* Effect.forEach(fresh, (row) => print(row, flags), { discard: true })
    else if (fresh.length) yield* print(fresh, flags)

    previous = new Set(keys)
    yield* Effect.sleep("5 seconds")
  }
})).pipe(Command.withDescription("Read recent log records. Use --follow to poll every five seconds."))

const traces = Command.make("traces").pipe(
  Command.withDescription("Find traces or inspect their spans."),
  Command.withSubcommands([
    Command.make("list", {
      ...target,
      ...period,
      app,
      mode: Flag.Literals("mode", Telemetry.Search.literals).pipe(
        Flag.withDefault("all" as const),
        Flag.withDescription("Which traces to find.")
      )
    }, (flags) => snapshot(flags, "traces", { mode: flags.mode, app: flags.app || undefined, since: flags.since }))
      .pipe(
        Command.withDescription("Find recent traces.")
      ),
    Command.make(
      "inspect",
      { ...target, ...period, id: Argument.String("trace") },
      (flags) => snapshot(flags, "trace", { id: flags.id, since: flags.since })
    ).pipe(Command.withDescription("Show the spans of one trace."))
  ])
)

const metrics = Command.make("metrics").pipe(
  Command.withDescription("Read a metrics panel with its source and freshness."),
  Command.withSubcommands(
    Telemetry.Panel.literals.map((panel) =>
      Command.make(
        panel,
        { ...target, ...period },
        (flags) => snapshot(flags, "metrics", { panel, since: flags.since })
      ).pipe(Command.withDescription("Read the " + panel + " panel."))
    )
  )
)

const usage = Command.make("usage", {
  ...target,
  app,
  since: Flag.Literals("since", Telemetry.TimeWindow.literals).pipe(
    Flag.withDefault("24h" as const),
    Flag.withDescription("How far back to read.")
  )
}, (flags) => snapshot(flags, "usage", { app: flags.app || undefined, since: flags.since })).pipe(
  Command.withDescription("Show AI token counts, settled costs and reservations in microdollars.")
)

const intelligence = Command.make("ai").pipe(
  Command.withDescription("Inspect model configuration and AI spend."),
  Command.withSubcommands([
    ...(["providers", "models", "budgets"] as const).map((resource) =>
      Command.make(resource).pipe(
        Command.withDescription("Inspect AI " + resource + "."),
        Command.withSubcommands([read("list", resource, "List AI " + resource + ".")])
      )
    ),
    usage
  ])
)

const inspect = Effect.fnUntraced(function*(context: string, id: string, json: boolean) {
  const api = yield* remote(context)
  const apps = yield* api.read("apps")
  const selected = apps.find((item) => item.id === id)
  if (!selected) return yield* new CliUsage({ message: "Unknown or disabled application. Run envoyos apps list." })

  yield* print(selected, { json })
})

/**
 * Commands that list and inspect applications on a remote installation.
 * @internal
 */
export const appCommands = [
  read("list", "apps", "List enabled applications on the remote installation."),
  Command.make(
    "inspect",
    { ...target, id: Argument.String("id") },
    (flags) => inspect(flags.context, flags.id, flags.json)
  ).pipe(Command.withDescription("Show one enabled application."))
]

/**
 * Commands that select an installation and sign in to it.
 * @internal
 */
export const remoteCommands = [
  context,
  Command.make(
    "login",
    { ...target, origin: origin.pipe(Argument.withDefault("")) },
    (flags) => Effect.gen(function*() {
      const api = yield* remote(flags.context, flags.origin)
      const result = yield* api.login

      if (flags.origin) {
        const store = yield* contexts
        const existing = store.current.entries.find((entry) => entry.origin === result.origin)
        if (existing) yield* store.change("use", existing.name)
        else yield* store.change("add", new URL(result.origin).host, result.origin)
      }

      yield* print(result, flags)
    })
  ).pipe(Command.withDescription("Pair this terminal with Home. An explicit URL saves and selects its context.")),
  Command.make("logout", target, (flags) => Effect.gen(function*() {
    const api = yield* remote(flags.context)
    yield* print(yield* api.logout, flags)
  })).pipe(Command.withDescription("Revoke this terminal's access.")),
  read("whoami", "whoami", "Show the paired terminal identity and expiry."),
  Command.make("remote").pipe(
    Command.withDescription("Check the remote installation."),
    Command.withSubcommands([
      Command.make("doctor", target, (flags) => Effect.gen(function*() {
        const api = yield* remote(flags.context)
        yield* print(yield* api.doctor, flags)
      })).pipe(Command.withDescription("Check that Home and the API answer.")),
      read("backup", "backup", "Show the latest backup reports.")
    ])
  ),
  Command.make("jobs").pipe(
    Command.withDescription("Inspect background jobs."),
    Command.withSubcommands([
      Command.make("list", { ...target, app }, (flags) => snapshot(flags, "jobs", { app: flags.app || undefined }))
        .pipe(
          Command.withDescription("List recent background jobs.")
        )
    ])
  ),
  read("machines", "machines", "Show worker capacity and heartbeats."),
  Command.make("storage").pipe(
    Command.withDescription("Inspect file storage."),
    Command.withSubcommands([
      Command.make("usage", { ...target, app }, (flags) => snapshot(flags, "storage", { app: flags.app || undefined }))
        .pipe(Command.withDescription("Show storage use."))
    ])
  ),
  Command.make("workflows").pipe(
    Command.withDescription("Inspect workflows and schedules."),
    Command.withSubcommands([
      read("list", "workflows", "List workflows that have run and their execution counts."),
      read("schedules", "schedules", "List owner and system schedules.")
    ])
  ),
  Command.make("connections").pipe(
    Command.withDescription("Inspect provider connections."),
    Command.withSubcommands([read("list", "connections", "List connection status without provider credentials.")])
  ),
  Command.make("access").pipe(
    Command.withDescription("Inspect device, sharing, invitation and application grants."),
    Command.withSubcommands(
      revocations.map(([resource]) => read(resource, resource, "List " + resource + "."))
    )
  ),
  Command.make("infra").pipe(
    Command.withDescription("Inspect the host's resources."),
    Command.withSubcommands([
      Command.make(
        "resources",
        { ...target, ...period },
        (flags) => snapshot(flags, "metrics", { panel: "infrastructure", since: flags.since })
      ).pipe(Command.withDescription("Read the infrastructure metrics panel."))
    ])
  ),
  logs,
  traces,
  metrics,
  Command.make("telemetry").pipe(
    Command.withDescription("Inspect telemetry delivery."),
    Command.withSubcommands([read("status", "telemetry", "Show the telemetry provider.")])
  ),
  intelligence,
  Command.make("agents").pipe(
    Command.withDescription("Inspect AI agents and their runs."),
    Command.withSubcommands([
      read("list", "agents", "List active agent revisions."),
      read("runs", "agent-runs", "List recent agent runs.")
    ])
  ),
  Command.make("mcp").pipe(
    Command.withDescription("Inspect MCP clients."),
    Command.withSubcommands([read("clients", "mcp", "List registered MCP clients.")])
  ),
  ...grants
]
