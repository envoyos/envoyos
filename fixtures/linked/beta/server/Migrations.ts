/**
 * Linked Beta's schema: links to Linked Alpha notes, and each `note.updated` event received.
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
    CREATE TABLE links (
      id uuid PRIMARY KEY,
      reference text NOT NULL,
      created bigint NOT NULL
    );
    --> statement-breakpoint
    CREATE TABLE deliveries (
      event text PRIMARY KEY,
      note text NOT NULL,
      revision integer NOT NULL,
      title text NOT NULL,
      received bigint NOT NULL
    );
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
