/**
 * Regenerate the Console preview catalogue from the live provider operations.
 *
 * Run it from the repository root after changing a provider operation. It writes one JSON line per operation, with no
 * trailing newline, for the Console preview to decode at load time.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { describe, search } from "@envoyos/integrations/Catalogue"
import { registered } from "@envoyos/integrations/providers/Operations"
import { Effect, FileSystem } from "effect"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  const rows = yield* Effect.forEach(search(), (item) =>
    describe(item.name).pipe(
      Effect.map(({ input, output }) => ({ ...item, host: registered.get(item.name)?.host ?? "", input, output }))
    ))

  yield* fs.writeFileString(
    "apps/console/src/preview/world/operations.snap",
    rows.map((row) => JSON.stringify(row)).join("\n")
  )
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
