/**
 * Derive deployment metadata from the fixed package set after Changesets runs.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Schema } from "effect"
import { argv } from "node:process"

import { Version } from "./Manifest.ts"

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

    if (duplicate) return yield* Effect.fail("Rename changeset already in prerelease history: " + duplicate)
  }

  const names = ["cli", "sdk", "runtime", "testing", "react", "ui"]
  const config = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Struct({
    fixed: Schema.Array(Schema.Array(Schema.String))
  })))(yield* fs.readFileString(".changeset/config.json"))
  const [group] = config.fixed
  if (
    config.fixed.length !== 1 || group.length !== names.length ||
    names.some((name) => !group.includes("@envoyos/" + name))
  ) {
    return yield* Effect.fail("Unexpected fixed release group")
  }

  for (const name of names) {
    const path = name === "cli" ? "apps/cli" : "packages/" + name
    const pkg = yield* manifest(path)
    if (pkg.name !== "@envoyos/" + name || pkg.version !== version || pkg.private !== (name === "cli")) {
      return yield* Effect.fail("Unexpected release package, version or visibility in " + path)
    }

    if (!released) continue
    const changelog = yield* fs.readFileString(path + "/CHANGELOG.md")
    const [heading, body] = changelog.split(/^## /m)[1]?.split(/\n([\s\S]*)/) ?? []
    if (heading !== version) return yield* Effect.fail("Missing current changelog in " + path)

    // Changesets repeats a shared entry in every affected package and appends dependency bookkeeping.
    for (const entry of body.split(/^(?=- |### )/m)) {
      if (!entry.startsWith("- ")) continue
      if (entry.startsWith("- Updated dependencies") || entry.startsWith("- @envoyos/")) continue

      notes.add(entry.trimEnd())
    }
  }

  const source =
    "/**\n * Platform release generated from the CLI package.\n * @stability unstable\n * @category constants\n * @since 0.0.1\n */\nexport const platformVersion = \"" +
    version + "\"\n"
  const path = "packages/protocol/src/Version.ts"
  if (write) yield* fs.writeFileString(path, source)
  if ((yield* fs.readFileString(path)) !== source) return yield* Effect.fail("Stale platform version")
  if (!released) return
  if (!notes.size) return yield* Effect.fail("Missing release notes")

  const record = JSON.stringify({ version, notes: [...notes].join("\n") }, null, 2) + "\n"
  if (write) yield* fs.writeFileString("release.json", record)
  if ((yield* fs.readFileString("release.json")) !== record) return yield* Effect.fail("Stale release record")
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
