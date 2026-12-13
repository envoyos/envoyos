/**
 * A paired terminal can inspect safe snapshots. Grant changes always require browser approval.
 * @stability unstable
 * @since 0.0.1
 */
import { registeredProducts } from "@envoyos/protocol/Application"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Console, Effect, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { contexts } from "./Contexts.ts"
import { remote } from "./Remote.ts"

const json = Flag.Boolean("json").pipe(Flag.withDefault(false), Flag.withDescription("Write compact JSON for scripts."))
const target = {
  json,
  context: Flag.String("context").pipe(Flag.withDefault(""), Flag.withDescription("Use a named installation."))
}
const app = Flag.String("app").pipe(Flag.withDefault(""))
const period = { since: Flag.Literals("since", Telemetry.window.literals).pipe(Flag.withDefault("15m" as const)) }

const print = (value: unknown, compact: boolean) => Console.log(JSON.stringify(value, null, compact ? undefined : 2))

const snapshot = Effect.fnUntraced(function*(
  settings: { readonly context: string; readonly json: boolean },
  command: string,
  options: object = {}
) {
  const api = yield* remote(settings.context)
  yield* print(yield* api.read(command, options), settings.json)
})

const read = (name: string, operation: string, description: string) =>
  Command.make(name, target, (flags) => snapshot(flags, operation)).pipe(Command.withDescription(description))

const name = Argument.String("name")
const origin = Argument.String("origin")
const context = Command.make("context").pipe(
  Command.withDescription("Choose a remote installation. Removing a name leaves its credential intact."),
  Command.withSubcommands([
    Command.make("list", { json }, ({ json }) => contexts.pipe(Effect.flatMap(({ current }) => print(current, json)))),
    Command.make("add", { name, origin, json }, (flags) => Effect.gen(function*() {
      const store = yield* contexts
      yield* print(yield* store.change("add", flags.name, flags.origin), flags.json)
    })).pipe(Command.withDescription("Save an HTTPS Home origin and make it active.")),
    ...(["use", "remove"] as const).map((operation) =>
      Command.make(operation, { name, json }, (flags) => Effect.gen(function*() {
        const store = yield* contexts
        yield* print(yield* store.change(operation, flags.name), flags.json)
      }))
    )
  ])
)

const revocations = { clients: "revoke", bindings: "binding-revoke", invites: "cancel", shares: "share-revoke" }
const grants = Object.entries(revocations).map(([resource, operation]) =>
  Command.make(resource).pipe(
    Command.withDescription("Inspect " + resource + " or prepare a revocation for browser confirmation."),
    Command.withSubcommands([
      read("list", resource, "List " + resource + "."),
      Command.make("revoke", { ...target, id: Argument.String("id") }, (flags) => Effect.gen(function*() {
        if (!Schema.is(Schema.String.check(Schema.isUUID()))(flags.id)) return yield* Effect.fail("Invalid grant ID.")

        const api = yield* remote(flags.context)
        const rows = yield* api.read(resource)
        const grant = Array.isArray(rows) && rows.find((row) => row.id === flags.id)
        if (!grant) return yield* Effect.fail("Unknown grant.")

        const link = new URL(api.auth)
        link.searchParams.set("revoke", operation)
        link.searchParams.set("id", flags.id)
        if (resource === "bindings") link.searchParams.set("revision", String(grant.revision))

        yield* print({ status: "awaiting-confirmation", review: link.href }, flags.json)
      }))
    ])
  )
)

const logs = (product?: string) =>
  Command.make("logs", {
    ...target,
    ...period,
    ...product ? {} : { app },
    level: Flag.Literals("level", Telemetry.level.literals).pipe(Flag.withDefault("")),
    follow: Flag.Boolean("follow").pipe(Flag.withDefault(false))
  }, (flags) => Effect.gen(function*() {
    const api = yield* remote(flags.context)
    let previous = new Set<string>()

    while (true) {
      const rows = yield* api.read("logs", {
        app: product ?? (flags.app || undefined),
        level: flags.level || undefined,
        since: flags.since
      })
      if (!Array.isArray(rows)) return yield* Effect.fail("Invalid log response.")

      if (!flags.follow) return yield* print(rows, flags.json)

      const current = new Set<string>()
      for (const row of rows) {
        const key = JSON.stringify(row)
        current.add(key)
        if (!previous.has(key)) yield* print(row, flags.json)
      }

      previous = current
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
      mode: Flag.Literals("mode", Telemetry.search.literals).pipe(Flag.withDefault("all" as const))
    }, (flags) => snapshot(flags, "traces", { mode: flags.mode, app: flags.app || undefined, since: flags.since })),
    Command.make(
      "inspect",
      { ...target, ...period, id: Argument.String("trace") },
      (flags) => snapshot(flags, "trace", { id: flags.id, since: flags.since })
    )
  ])
)

const metrics = Command.make("metrics").pipe(
  Command.withDescription("Read a metrics panel with its source and freshness."),
  Command.withSubcommands(
    Telemetry.panel.literals.map((panel) =>
      Command.make(
        panel,
        { ...target, ...period },
        (flags) => snapshot(flags, "metrics", { panel, since: flags.since })
      )
    )
  )
)

const usage = (product?: string) =>
  Command.make("usage", {
    ...target,
    ...product ? {} : { app },
    since: Flag.Literals("since", Telemetry.window.literals).pipe(Flag.withDefault("24h" as const))
  }, (flags) => snapshot(flags, "usage", { app: product ?? (flags.app || undefined), since: flags.since })).pipe(
    Command.withDescription("Show AI token counts, settled costs and reservations in microdollars.")
  )

const intelligence = Command.make("ai").pipe(
  Command.withDescription("Inspect model configuration and AI spend."),
  Command.withSubcommands([
    ...["providers", "models", "budgets"].map((resource) =>
      Command.make(resource).pipe(Command.withSubcommands([read("list", resource, "List AI " + resource + ".")]))
    ),
    usage()
  ])
)

const inspect = Effect.fnUntraced(function*(context: string, id: string, compact: boolean) {
  const api = yield* remote(context)
  const apps = yield* api.read("apps")
  const selected = Array.isArray(apps) && apps.find((item) => item.id === id)
  if (!selected) return yield* Effect.fail("Unknown or disabled application.")

  yield* print(selected, compact)
})

/** @internal */
export const appCommands = [
  read("list", "apps", "List enabled applications on the remote installation."),
  Command.make(
    "inspect",
    { ...target, id: Argument.String("id") },
    (flags) => inspect(flags.context, flags.id, flags.json)
  )
]

/** @internal */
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

      yield* print(result, flags.json)
    })
  ).pipe(Command.withDescription("Pair this terminal with Home. An explicit URL saves and selects its context.")),
  read("logout", "logout", "Revoke this terminal's access."),
  read("whoami", "whoami", "Show the paired terminal identity and expiry."),
  Command.make("remote").pipe(
    Command.withDescription("Check the remote installation."),
    Command.withSubcommands([
      Command.make("doctor", target, (flags) => Effect.gen(function*() {
        const api = yield* remote(flags.context)
        yield* print(yield* api.doctor, flags.json)
      })),
      read("backup", "backup", "List recent recovery points.")
    ])
  ),
  Command.make("jobs").pipe(Command.withSubcommands([
    Command.make("list", { ...target, app }, (flags) => snapshot(flags, "jobs", { app: flags.app || undefined }))
  ])),
  read("machines", "machines", "Show worker capacity and heartbeats."),
  Command.make("storage").pipe(Command.withSubcommands([
    Command.make("usage", { ...target, app }, (flags) => snapshot(flags, "storage", { app: flags.app || undefined }))
  ])),
  Command.make("workflows").pipe(Command.withSubcommands([
    read("list", "workflows", "List workflows that have run and their execution counts."),
    read("schedules", "schedules", "List owner and system schedules.")
  ])),
  Command.make("connections").pipe(Command.withSubcommands([
    read("list", "connections", "List connection status without provider credentials.")
  ])),
  Command.make("access").pipe(
    Command.withDescription("Inspect device, sharing, invitation and application grants."),
    Command.withSubcommands(
      Object.keys(revocations).map((resource) => read(resource, resource, "List " + resource + "."))
    )
  ),
  Command.make("infra").pipe(Command.withSubcommands([
    Command.make(
      "resources",
      { ...target, ...period },
      (flags) => snapshot(flags, "metrics", { panel: "infrastructure", since: flags.since })
    )
  ])),
  logs(),
  traces,
  metrics,
  Command.make("telemetry").pipe(
    Command.withSubcommands([read("status", "telemetry", "Show the telemetry provider.")])
  ),
  intelligence,
  Command.make("agents").pipe(Command.withSubcommands([
    read("list", "agents", "List active agent revisions."),
    read("runs", "agent-runs", "List recent agent runs.")
  ])),
  Command.make("mcp").pipe(Command.withSubcommands([read("clients", "mcp", "List registered MCP clients.")])),
  ...grants
]

/** @internal */
export const productCommands = registeredProducts.map(({ id, name }) =>
  Command.make(id).pipe(
    Command.withDescription("Inspect " + name + " on the selected installation."),
    Command.withSubcommands([
      Command.make("status", target, (flags) => inspect(flags.context, id, flags.json)),
      Command.make("jobs", target, (flags) => snapshot(flags, "jobs", { app: id })),
      logs(id),
      usage(id)
    ])
  )
)
