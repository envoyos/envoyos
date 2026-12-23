import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"

describe("baseline", () => {
  // The hand-written SQL only reaches a database through the baseline migration, so an edit made without
  // `pnpm db:baseline` would never run.
  it.effect("ends each journal's first migration with its hand-written SQL", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path

      for (const [name, folder] of [["core", "apps/server/drizzle"], ["fixtures", "apps/server/drizzle-fixtures"]]) {
        const [first] = (yield* fs.readDirectory(folder)).sort()
        const migration = yield* fs.readFileString(join(folder, first, "migration.sql"))
        const handwritten = yield* fs.readFileString(join("apps/server/drizzle-handwritten", name + ".sql"))

        assert.match(first, /_baseline$/)
        assert.isTrue(migration.endsWith("\n--> statement-breakpoint\n" + handwritten), name)
      }
    }).pipe(Effect.provide(NodeServices.layer)))
})
