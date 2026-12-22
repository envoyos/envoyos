/**
 * The generated `server/Migrations.ts`: the Notes schema, applied in order and verified on start.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Migrations.ts`. With `jobs`, it adds the trashed column and the job outbox.
 * @internal
 */
export const migrations = (jobs: boolean) => `import { migrate, verify } from "@envoyos/runtime/Database"
${jobs ? "import { migration as outbox } from \"@envoyos/runtime/Outbox\"\n" : ""}
import { application } from "../app.ts"

export const steps = [
  {
    version: 1,
    sql: \`
      CREATE TABLE trials (workspace text PRIMARY KEY, expires bigint NOT NULL);
      --> statement-breakpoint
      CREATE TABLE notes (
        workspace text NOT NULL,
        id uuid PRIMARY KEY DEFAULT uuidv7(),
        title text NOT NULL,
        content text NOT NULL${jobs ? ",\n        trashed boolean NOT NULL DEFAULT false" : ""}
      );
      --> statement-breakpoint
      CREATE INDEX notes_by_workspace ON notes (workspace, id);
      --> statement-breakpoint
      CREATE TABLE saves (
        workspace text NOT NULL,
        principal text NOT NULL,
        operation uuid NOT NULL,
        digest text NOT NULL,
        note uuid NOT NULL,
        PRIMARY KEY (workspace, principal, operation)
      );
      --> statement-breakpoint
      CREATE TABLE preferences (
        workspace text NOT NULL,
        principal text NOT NULL,
        compact boolean NOT NULL,
        PRIMARY KEY (workspace, principal)
      );${jobs ? "\n      --> statement-breakpoint\n      ${outbox}" : ""}
    \`
  }
]

export const migrations = migrate(application.id, steps)

export const verifySchema = verify(application.id, steps)
`
