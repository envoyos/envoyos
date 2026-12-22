/**
 * Derive deployment metadata from the fixed package set after Changesets runs.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Version } from "@envoyos/host/Manifest"
import { Effect, FileSystem, Schema } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { relative } from "node:path"
import { argv, cwd } from "node:process"

import { ReleaseRejected } from "./Publisher.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const decode = Schema.decodeEffect(Schema.fromJsonString(Schema.Struct({
    name: Schema.String,
    version: Version,
    private: Schema.Boolean
  })))
  const manifest = (path: string) => fs.readFileString(path + "/package.json").pipe(Effect.flatMap(decode))
  const anchor = yield* manifest("apps/cli")
  const version = anchor.version
  const write = argv.includes("--write")
  const released = write || (yield* fs.exists("release.json")) || (yield* fs.exists("apps/cli/CHANGELOG.md"))
  const notes = new Set<string>()

  // Reusing an archived filename overwrites the earlier beta note when Changesets stages the next build.
  if (yield* fs.exists(".changeset/pre")) {
    const archived = new Set(yield* fs.readDirectory(".changeset/pre"))
    const duplicate = (yield* fs.readDirectory(".changeset")).find((name) => archived.has(name))

    if (duplicate) {
      return yield* new ReleaseRejected({
        reason: "Order",
        message: "Rename .changeset/" + duplicate + ". It is already in prerelease history."
      })
    }
  }

  yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Struct({
    fixed: Schema.Tuple([Schema.Tuple([Schema.Literal("@envoyos/*")])])
  })))(yield* fs.readFileString(".changeset/config.json"))

  // Changesets excludes the workspace root from its fixed group.
  if (write) {
    const root = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))(
      yield* fs.readFileString("package.json")
    )
    yield* fs.writeFileString("package.json", JSON.stringify({ ...root, version }, null, 2) + "\n")
  }

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const listing = yield* spawner.string(ChildProcess.make("pnpm", ["-r", "list", "--parseable", "--depth", "-1"]))
  const paths = listing.trim().split(/\r?\n/).map((dir) => relative(cwd(), dir) || ".").sort()
  const publicPaths = new Set([
    "packages/sdk",
    "packages/runtime",
    "packages/testing",
    "packages/react",
    "packages/ui",
    "packages/preview"
  ])
  for (const path of paths) {
    const pkg = yield* manifest(path)
    const publish = publicPaths.delete(path)
    if (
      !pkg.name.startsWith("@envoyos/") || pkg.version !== version || pkg.private === publish ||
      (publish && pkg.name !== path.replace("packages/", "@envoyos/")) ||
      (path === "apps/cli" && pkg.name !== "@envoyos/cli")
    ) {
      return yield* new ReleaseRejected({
        reason: "Mismatch",
        message: "Unexpected release package, version or visibility in " + path + ". Match the CLI version " + version +
          "."
      })
    }

    if (!released || path === ".") continue
    const changelog = yield* fs.readFileString(path + "/CHANGELOG.md")
    const [heading, body] = changelog.split(/^## /m)[1]?.split(/\n([\s\S]*)/) ?? []
    if (heading !== version) {
      return yield* new ReleaseRejected({
        reason: "Missing",
        message: path + "/CHANGELOG.md has no entry for " + version + ". Run pnpm release:version."
      })
    }

    // Changesets repeats a shared entry in every affected package and appends dependency bookkeeping.
    for (const entry of body.split(/^(?=- |### )/m)) {
      if (!entry.startsWith("- ")) continue
      if (entry.startsWith("- Updated dependencies") || entry.startsWith("- @envoyos/")) continue

      notes.add(entry.trimEnd())
    }
  }

  if (publicPaths.size) {
    return yield* new ReleaseRejected({
      reason: "Missing",
      message: "The workspace lacks the public packages " + [...publicPaths].join(", ") + "."
    })
  }

  const source =
    "/**\n * Platform release generated from the CLI package.\n * @stability unstable\n * @since 0.0.1\n */\n\n" +
    "/**\n * The platform release every public package shares.\n * @stability unstable\n * @category constants\n" +
    " * @since 0.0.1\n */\nexport const platformVersion = \"" + version + "\"\n"
  const path = "packages/protocol/src/Version.ts"
  if (write) yield* fs.writeFileString(path, source)
  if ((yield* fs.readFileString(path)) !== source) {
    return yield* new ReleaseRejected({
      reason: "Mismatch",
      message: "Stale platform version in " + path + ". Run pnpm release:version."
    })
  }
  if (!released) return
  if (!notes.size) {
    return yield* new ReleaseRejected({ reason: "Missing", message: "Add a changeset with release notes." })
  }

  const record = JSON.stringify({ version, notes: [...notes].join("\n") }, null, 2) + "\n"
  if (write) yield* fs.writeFileString("release.json", record)
  if ((yield* fs.readFileString("release.json")) !== record) {
    return yield* new ReleaseRejected({
      reason: "Mismatch",
      message: "Stale release record. Run pnpm release:version."
    })
  }
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
