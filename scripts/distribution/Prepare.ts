/**
 * Generate release notes without committing to the protected source branch.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Effect, FileSystem, Path, Schema } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { History, planRelease } from "./ReleasePlan.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const root = yield* Config.NonEmptyString("RELEASE_DIR")
  const channel = yield* Config.schema(Schema.Literals(["stable", "beta", "rc"]), "CHANNEL")
  const history = yield* Schema.decodeEffect(History)(yield* fs.readFileString(join(root, "history.json")))
  const base = yield* Config.NonEmptyString("BASE_VERSION")
  const { prior, stable, version } = yield* Effect.try({
    try: () => planRelease(history, channel, base),
    catch: (error) => String(error)
  })
  const previous = prior.stable

  const git = yield* ChildProcessSpawner.ChildProcessSpawner
  for (const [name, tag] of Object.entries(prior)) {
    yield* fs.writeFileString(join(root, name), tag ?? "")
    if (!tag) continue

    const check = ChildProcess.make("git", ["merge-base", "--is-ancestor", "refs/tags/v" + tag, "HEAD"])
    if ((yield* git.exitCode(check)) !== 0) return yield* Effect.fail("Missing previous revision v" + tag)
  }

  const consumed = new Set(
    previous
      ? yield* git.lines(ChildProcess.make("git", ["ls-tree", "--name-only", "refs/tags/v" + previous + ":.changes"]))
      : []
  )
  const pending = (yield* fs.readDirectory(".changes")).filter((name) => name.endsWith(".md") && !consumed.has(name))
  if (pending.length === 0) return yield* Effect.fail("Add a release note under .changes/ before publishing.")

  const fragments = yield* Effect.forEach(pending.sort(), (name) => Effect.gen(function*() {
    const note = (yield* fs.readFileString(join(".changes", name))).trim()
    if (!note.startsWith("- ")) return yield* Effect.fail("Expected a Markdown list in .changes/" + name)
    return note
  }))

  const notes = fragments.join("\n")
  const changelog = [{ version, notes }, ...stable].map((entry) => "## " + entry.version + "\n\n" + entry.notes.trim())

  yield* fs.writeFileString(join(root, "version"), version)
  yield* fs.writeFileString(join(root, "notes.md"), notes + "\n")
  yield* fs.writeFileString(join(root, "CHANGELOG.md"), "# Changelog\n\n" + changelog.join("\n\n") + "\n")
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
