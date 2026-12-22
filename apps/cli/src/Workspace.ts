/**
 * Create independent applications with the embedded starter.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { CliUsage } from "./Failure.ts"
import { author, create } from "./starter/Commands.ts"
import { examples } from "./starter/Examples.ts"

/**
 * Commands that create and author independent applications from the embedded starter.
 * @internal
 */
export const workspaceCommands = [
  author,
  Command.make(
    "create",
    {
      kind: Argument.String("kind"),
      profile: Flag.Literals("profile", ["static", "data", "background"]).pipe(
        Flag.withDefault("data" as const),
        Flag.withDescription("Static utility, Notes API (default), or Notes with jobs.")
      ),
      app: Argument.String("app"),
      name: Argument.String("name").pipe(Argument.withDefault("")),
      lockfile: Flag.Boolean("lockfile").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Resolve a pnpm lockfile for an independent application.")
      ),
      interactive: Flag.Boolean("interactive").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Prompt for a name, interface and confirmation.")
      ),
      custom: Flag.Boolean("custom").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Use React without the system UI kit.")
      ),
      headless: Flag.Boolean("headless").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Generate a PostgreSQL API without browser dependencies.")
      ),
      system: Flag.Boolean("system").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Include the system UI kit (default).")
      ),
      preview: Flag.Boolean("preview").pipe(
        Flag.withDefault(false),
        Flag.withDescription("List proposed files without writing them.")
      ),
      example: Flag.Literals("example", examples).pipe(
        Flag.optional,
        Flag.withDescription("Add a cross-app example to a background app: provides, uses or subscribes.")
      )
    },
    ({ kind, ...options }) =>
      kind === "app" ? create(options) : Effect.fail(new CliUsage({ message: "Expected create app <id>." }))
  ).pipe(Command.withDescription("Create an independent app."))
]
