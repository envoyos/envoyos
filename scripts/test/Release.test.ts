import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path, PlatformError } from "effect"
import { activate, stage } from "../release/Site.ts"

it.effect("preserves old lazy assets and leaves the active release unchanged on incomplete rollback", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const { join } = yield* Path.Path

    const directory = "research/scratchpad"
    yield* fs.makeDirectory(directory, { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "release-" })

    const dist = join(root, "alpha/dist")
    const active = join(root, "current/alpha")

    const publish = Effect.fnUntraced(function*(revision: string) {
      const path = "assets/" + revision + ".js"

      yield* fs.writeFileString(join(dist, "revision.txt"), revision)
      yield* fs.writeFileString(join(dist, "index.html"), "<script src=\"/assets/main.js\"></script>" + revision)
      yield* fs.writeFileString(join(dist, path), revision)
      yield* fs.writeFileString(
        join(dist, ".vite/manifest.json"),
        JSON.stringify({
          "index.html": { file: "assets/main.js", dynamicImports: ["details"] },
          details: { file: path }
        })
      )

      yield* stage(root, {
        revision,
        image: "sha256:" + "b".repeat(64),
        domain: "envoyos.localhost",
        disabled: ["beta"]
      }, root)
      yield* activate(root, revision)
    })

    yield* fs.makeDirectory(join(dist, "assets"), { recursive: true })
    yield* fs.makeDirectory(join(dist, ".vite"))
    yield* fs.writeFileString(join(dist, "assets/main.js"), "shared")

    yield* publish("A")
    yield* publish("B")

    assert.strictEqual(yield* fs.readFileString(join(active, "assets/A.js")), "A")

    yield* fs.remove(join(active, "assets/A.js"))
    const failure = yield* Effect.flip(activate(root, "A"))

    assert.isTrue(PlatformError.isPlatformError(failure) && failure.reason._tag === "NotFound")
    assert.strictEqual(
      yield* fs.readFileString(join(active, "index.html")),
      "<script src=\"/assets/main.js\"></script>B"
    )
  }).pipe(Effect.provide(NodeServices.layer)))
