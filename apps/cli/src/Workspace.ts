/**
 * Source-only tools run with the checkout's Node dependencies.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

const run = Effect.fnUntraced(function*(words: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const file = "scripts/create/Main.ts"
  if (!(yield* fs.exists(file))) return yield* Effect.fail("Run this command at the root of a Personal OS checkout.")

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
  Command.make("dev", { app: Argument.String("app") }, ({ app }) => run(["dev", app])).pipe(
    Command.withDescription("Rebuild an app in the current checkout.")
  ),
  Command.make("create", {
    kind: Argument.String("kind"),
    app: Argument.String("app"),
    name: Argument.String("name").pipe(Argument.withDefault("")),
    headless: Flag.Boolean("headless").pipe(Flag.withDefault(false)),
    system: Flag.Boolean("system").pipe(Flag.withDefault(false)),
    server: Flag.Boolean("server").pipe(Flag.withDefault(false)),
    preview: Flag.Boolean("preview").pipe(Flag.withDefault(false))
  }, ({ kind, app, name, ...flags }) =>
    run([
      "create",
      kind,
      app,
      ...name ? [name] : [],
      ...Object.entries(flags).filter(([, enabled]) => enabled).map(([key]) => "--" + key)
    ])).pipe(Command.withDescription("Generate an app, widget, command, job or integration in this checkout."))
]
