/**
 * Route independent applications to the embedded starter and internal modules to the checkout.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { author, create } from "./starter/Commands.ts"

const run = Effect.fnUntraced(function*(words: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const file = "scripts/create/Main.ts"
  if (!(yield* fs.exists(file))) return yield* Effect.fail("Run this command at the root of an EnvoyOS checkout.")

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(
    ChildProcess.make("node", ["--conditions=workspace-source", file, ...words], {
      stdout: "inherit",
      stderr: "inherit"
    })
  ).pipe(Effect.mapError(() => "Install Node.js and the workspace dependencies to run developer commands."))

  if (code !== 0) return yield* Effect.fail("Workspace command failed.")
})

/** @internal */
export const workspaceCommands = [
  author,
  Command.make("dev", { app: Argument.String("app") }, ({ app }) => run(["dev", app])).pipe(
    Command.withDescription("Rebuild an app in the current checkout.")
  ),
  Command.make(
    "create",
    {
      kind: Argument.String("kind"),
      app: Argument.String("app"),
      name: Argument.String("name").pipe(Argument.withDefault("")),
      lockfile: Flag.Boolean("lockfile").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Resolve a pnpm lockfile for an independent application.")
      ),
      workspace: Flag.Boolean("workspace").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Generate a private module in the platform checkout.")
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
      server: Flag.Boolean("server").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Include a server adapter for a private workspace module.")
      ),
      preview: Flag.Boolean("preview").pipe(
        Flag.withDefault(false),
        Flag.withDescription("List proposed files without writing them.")
      )
    },
    Effect.fnUntraced(function*({ kind, app, name, workspace, ...flags }) {
      if (kind === "app" && !workspace && !flags.server) return yield* create({ app, name, ...flags })

      return yield* run([
        "create",
        kind,
        app,
        ...name ? [name] : [],
        ...Object.entries(flags).filter(([, enabled]) => enabled).map(([key]) => "--" + key)
      ])
    })
  ).pipe(Command.withDescription("Create an independent app or a workspace module."))
]
