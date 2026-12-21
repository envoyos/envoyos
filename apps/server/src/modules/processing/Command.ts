/**
 * Local operator commands for processing files without an HTTP upload.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { Principal } from "@envoyos/integrations/Authority"
import { Console, Effect, FileSystem } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import type { HttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import type { OperatorError } from "../system/OperatorError.ts"
import { publicAsset } from "./Delivery.ts"
import { preview, recognize, scan } from "./Files.ts"
import { geocode } from "./Geocoding.ts"
import { collect } from "./Transport.ts"

const input = Argument.String("input")
const output = Argument.String("output")

const read = Effect.fnUntraced(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  return yield* collect(fs.stream(path))
})

type AsPrincipal = <A, E, R>(
  work: (actor: Principal) => Effect.Effect<A, E, R>
) => Effect.Effect<
  void,
  OperatorError,
  Exclude<R, Database | Credentials> | FileSystem.FileSystem | HttpClient.HttpClient
>

/**
 * Commands operate only on explicit local files and never replace existing output.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const processing = (withPrincipal: AsPrincipal) => Command.make("processing").pipe(Command.withSubcommands([
  ...(["thumbnail", "pdf"] as const).map((name) =>
    Command.make(name, { input, output }, ({ input, output }) => Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const result = yield* preview(name, yield* read(input))

      yield* fs.writeFile(output, result, { flag: "wx", mode: 0o600 })
    }))
  ),
  Command.make(
    "scan",
    { input },
    ({ input }) => read(input).pipe(Effect.flatMap(scan), Effect.andThen(Console.log("Clean")))
  ),
  Command.make(
    "ocr",
    { input, app: Flag.String("app"), profile: Flag.String("profile").pipe(Flag.withDefault("ocr")) },
    ({ input, app, profile }) =>
      withPrincipal((actor) =>
        read(input).pipe(
          Effect.flatMap((bytes) => recognize(bytes, { actor, app, profile, key: randomUUID() }))
        )
      )
  ),
  Command.make(
    "geocode",
    { address: Argument.String("address") },
    ({ address }) => geocode(address).pipe(Effect.flatMap((rows) => Console.log(JSON.stringify(rows))))
  ),
  Command.make(
    "public-url",
    { url: Argument.String("url") },
    ({ url }) => publicAsset(url).pipe(Effect.flatMap((url) => Console.log(url)))
  )
]))
