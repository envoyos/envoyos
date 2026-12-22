/**
 * Linked Alpha's schema: one notes table.
 * @stability unstable
 * @since 0.0.1
 */
import type * as PgClient from "@effect/sql-pg/PgClient"
import { migrate, type MigrationError, verify } from "@envoyos/runtime/Database"
import type { Effect } from "effect"

import { application } from "../app.ts"

const steps = [{
  version: 1,
  sql: `
    CREATE TABLE notes (
      id uuid PRIMARY KEY,
      title text NOT NULL,
      revision integer NOT NULL DEFAULT 1,
      updated bigint NOT NULL
    );
    --> statement-breakpoint
    CREATE INDEX notes_by_update ON notes (updated DESC);
  `
}]

/**
 * Applies the schema.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const migrations: Effect.Effect<number, MigrationError, PgClient.PgClient> = migrate(application.id, steps)

/**
 * Fails when the database is not at this schema.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const verifySchema: Effect.Effect<undefined, MigrationError, PgClient.PgClient> = verify(application.id, steps)
