/**
 * Every literal log message in Core and the server must be registered, or it reaches Console and the collector as
 * `runtime` with its meaning lost.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"

import { isLogMessage } from "@envoyos/telemetry/Telemetry"

// A message built at run time, such as `name + " failed"`, cannot be checked here.
const literal = /Effect\.log(?:Warning|Error|Info|Debug|Fatal|Trace)?\(\s*"([^"]+)"\s*[,)]/g

it.effect("registers every literal log message in Core and the server", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = path.resolve(import.meta.dirname, "../../../..")
    const packages = (yield* fs.readDirectory(path.join(root, "core"))).map((name) =>
      path.join(root, "core", name, "src")
    )
    const sources = new Array<string>()

    for (const directory of [...packages, path.join(root, "apps/server/src")]) {
      if (!(yield* fs.exists(directory))) continue

      for (const file of yield* fs.readDirectory(directory, { recursive: true })) {
        if (file.endsWith(".ts")) sources.push(path.join(directory, file))
      }
    }

    const unregistered = new Set<string>()

    for (const source of sources) {
      for (const [, message] of (yield* fs.readFileString(source)).matchAll(literal)) {
        if (!isLogMessage(message)) unregistered.add(message)
      }
    }

    assert.deepStrictEqual([...unregistered], [])
  }).pipe(Effect.provide(NodeServices.layer)))
