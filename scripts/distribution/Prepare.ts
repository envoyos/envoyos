/**
 * Generate release notes without committing to the protected source branch.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Effect, FileSystem, Path, Schema } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { ReleaseRejected } from "./Publisher.ts"
import { History, planRelease } from "./ReleasePlan.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const root = yield* Config.NonEmptyString("RELEASE_DIR")
  const record = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Struct({
    version: Schema.String,
    notes: Schema.NonEmptyString
  })))(yield* fs.readFileString("release.json"))
  const history = yield* Schema.decodeEffect(History)(yield* fs.readFileString(join(root, "history.json")))
  const { prior, stable, version, channel } = yield* Effect.try({
    try: () => planRelease(history, record.version),
    // planRelease throws only Errors that carry an owner-facing sentence.
    catch: (error) => new ReleaseRejected({ reason: "Order", message: (error as Error).message })
  })
  yield* fs.writeFileString(join(root, "channel"), channel)

  const git = yield* ChildProcessSpawner.ChildProcessSpawner
  for (const [name, tag] of Object.entries(prior)) {
    yield* fs.writeFileString(join(root, name), tag ?? "")
    if (!tag) continue

    const check = ChildProcess.make("git", ["merge-base", "--is-ancestor", "refs/tags/v" + tag, "HEAD"])
    if ((yield* git.exitCode(check)) !== 0) {
      return yield* new ReleaseRejected({
        reason: "Missing",
        message: "HEAD does not contain v" + tag + ". Release from a commit after it."
      })
    }
  }

  const notes = record.notes
  const changelog = [{ version, notes }, ...stable].map((entry) => "## " + entry.version + "\n\n" + entry.notes.trim())

  yield* fs.writeFileString(join(root, "version"), version)
  yield* fs.writeFileString(join(root, "notes.md"), notes + "\n")
  yield* fs.writeFileString(join(root, "CHANGELOG.md"), "# Changelog\n\n" + changelog.join("\n\n") + "\n")
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
