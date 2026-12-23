import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { runMigrations } from "@envoyos/database/migrations/Runner"
import { ConfigProvider, Effect, FileSystem, Layer, Path, Redacted } from "effect"

import { Postgres, workerCluster } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "60 seconds" })("Migrations", (it) => {
  it.effect("applies a no-transaction migration outside the batch transaction", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { address, env } = yield* workerCluster

      // The workspace already holds the real history, so only the added migration is pending.
      const folder = yield* fs.makeTempDirectoryScoped()
      yield* fs.copy("apps/server/drizzle", folder)
      yield* fs.makeDirectory(path.join(folder, "29991231000000_concurrent-index"))
      yield* fs.writeFileString(
        path.join(folder, "29991231000000_concurrent-index", "migration.sql"),
        `-- envoyos:no-transaction
CREATE INDEX CONCURRENTLY "test_owner_concurrent" ON "core"."owner" ("id");
--> statement-breakpoint
CREATE INDEX CONCURRENTLY "test_retention_concurrent" ON "core"."retention_runs" ("ran_at");`
      )

      const migrator = PgClient.layer({
        url: Redacted.make("postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address + "/workspace"),
        maxConnections: 2
      })
      const config = ConfigProvider.layer(ConfigProvider.fromUnknown({ MIGRATIONS_DIRECTORY: folder }))

      const report = yield* runMigrations("migrate", false).pipe(Effect.provide(Layer.mergeAll(migrator, config)))
      assert.deepStrictEqual(report.applied, ["29991231000000_concurrent-index"])

      const indexes = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient
        return yield* sql<{ name: string; valid: boolean }>`
          SELECT c.relname AS name, i.indisvalid AS valid
          FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
          WHERE c.relname IN ('test_owner_concurrent', 'test_retention_concurrent') ORDER BY c.relname
        `
      }).pipe(Effect.provide(migrator))
      assert.deepStrictEqual(indexes, [
        { name: "test_owner_concurrent", valid: true },
        { name: "test_retention_concurrent", valid: true }
      ])

      const again = yield* runMigrations("check", false).pipe(Effect.provide(Layer.mergeAll(migrator, config)))
      assert.deepStrictEqual(again.pending, [])
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
})
