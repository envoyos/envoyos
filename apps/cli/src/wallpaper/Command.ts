/**
 * Create, preview, validate and pack a portable wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { CliUsage } from "../Failure.ts"
import { preview } from "./Preview.ts"
import { create, project } from "./Project.ts"

const directory = Argument.String("directory").pipe(Argument.withDefault("."))

/** @internal */
export const wallpaper = Command.make("wallpaper").pipe(Command.withSubcommands([
  Command.make(
    "create",
    { directory: Argument.String("directory") },
    ({ directory }) => create(directory).pipe(Effect.andThen(Console.log("Created " + directory)))
  ),
  Command.make(
    "dev",
    { directory, port: Flag.Int("port").pipe(Flag.withDefault(4188)) },
    ({ directory, port }) => Effect.scoped(preview(directory, port))
  ).pipe(Command.withDescription("Preview a web wallpaper and reload when its files change.")),
  Command.make(
    "validate",
    { input: Argument.String("path").pipe(Argument.withDefault(".")) },
    ({ input }) => Effect.gen(function*() {
      const { manifest } = yield* project(input)

      yield* Console.log("Valid " + manifest.type + " wallpaper: " + manifest.name)
    })
  ),
  Command.make(
    "pack",
    { directory, output: Flag.String("output").pipe(Flag.withDefault("")) },
    ({ directory, output }) => Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, bytes } = yield* project(directory)
      const target = output || root + ".envoywall"

      if ((yield* fs.lstat(root)).type !== "Directory") {
        return yield* new CliUsage({ message: "Choose a wallpaper directory." })
      }

      yield* fs.writeFile(target, bytes, { flag: "wx" })
      yield* Console.log("Packed " + path.resolve(target))
    })
  )
]))
