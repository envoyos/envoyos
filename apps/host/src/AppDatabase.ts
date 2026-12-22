/**
 * Per-application PostgreSQL databases and roles on the shared cluster: names, privileges, connection limits and
 * provisioning. Credentials travel on stdin, never in argv.
 * @stability unstable
 * @since 0.0.1
 */
import { presets, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Effect, Schema } from "effect"

import { connectionGuard, migrationConnections, refusal } from "./ConnectionBudget.ts"
import { docker, psql } from "./Docker.ts"
import { HostPrecondition, HostUsage, ReviewChanged } from "./HostError.ts"

/**
 * The database and runtime role name of an application, `app_<uuid without dashes>`. The migration role adds `_m`.
 * Throws when `id` is not a UUID.
 * @stability unstable
 * @category names
 * @since 0.0.1
 */
export function databaseName(id: string) {
  return "app_" + Schema.decodeUnknownSync(Schema.String.check(Schema.isUUID()))(id).replaceAll("-", "").toLowerCase()
}

/**
 * Schema privileges for an application database: the runtime role reads and writes, only the migration role
 * creates objects.
 * @stability unstable
 * @category privileges
 * @since 0.0.1
 */
export function applicationPrivileges(id: string) {
  const name = databaseName(id)
  return `REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM ${name};
GRANT USAGE ON SCHEMA public TO ${name};
GRANT CREATE,USAGE ON SCHEMA public TO ${name}_m;
ALTER DEFAULT PRIVILEGES FOR ROLE ${name}_m REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE ${name}_m IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO ${name};
ALTER DEFAULT PRIVILEGES FOR ROLE ${name}_m IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO ${name};
`
}

/**
 * Change an application's connection limit under the cluster budget. With `reviewOnly`, only check that it fits.
 * @stability unstable
 * @category connections
 * @since 0.0.1
 */
export const updateConnections = Effect.fnUntraced(
  function*(postgres: string, id: string, connections: number, reviewOnly = false) {
    const name = databaseName(id)
    if (!Schema.is(ResourceLimits.fields.connections)(connections)) {
      return yield* new HostUsage({ message: "Choose a connection limit the resource presets allow." })
    }
    const result = yield* psql(
      postgres,
      "postgres",
      connectionGuard(name, connections) +
        (reviewOnly ? "SELECT 1;\n" : `ALTER ROLE ${name} CONNECTION LIMIT ${connections};\n`),
      { user: "postgres" }
    )
    if (result.startsWith("exhausted ")) return yield* refusal(result, connections)
  }
)

/**
 * Create or repair an application's database, runtime role and migration role, then set both passwords.
 * `password` and `migrator` are 64-hex secrets. Idempotent: an existing database keeps its data.
 * @stability unstable
 * @category provisioning
 * @since 0.0.1
 */
export const provision = Effect.fn("Applications.provision")(
  function*(
    postgres: string,
    id: string,
    password: string,
    migrator: string,
    connections: number = presets.Standard.connections,
    administrator: "postgres" | "workspace" = "postgres"
  ) {
    if (!Schema.is(ResourceLimits.fields.connections)(connections)) {
      return yield* new HostUsage({ message: "Choose a connection limit the resource presets allow." })
    }
    const name = databaseName(id)
    if (![password, migrator].every((value) => /^[a-f0-9]{64}$/.test(value))) {
      return yield* new HostUsage({ message: "The local database secrets must be 64 hexadecimal characters." })
    }
    const query = (sql: string) => psql(postgres, "postgres", sql, { user: administrator })

    // CREATE DATABASE cannot run in a transaction. Keep new databases closed until PUBLIC has no rights.
    const result = yield* query(
      `${connectionGuard(name, connections)}SELECT 'CREATE DATABASE ${name} ALLOW_CONNECTIONS false' WHERE NOT EXISTS
    (SELECT FROM pg_database WHERE datname='${name}')\n\\gexec
SELECT 'CREATE ROLE ${name} NOLOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${name}')\n\\gexec
SELECT 'CREATE ROLE ${name}_m NOLOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${name}_m')\n\\gexec
REVOKE ALL ON DATABASE ${name} FROM PUBLIC;
GRANT CONNECT ON DATABASE ${name} TO ${name}, ${name}_m;
ALTER ROLE ${name} CONNECTION LIMIT ${connections};
ALTER ROLE ${name}_m CONNECTION LIMIT ${migrationConnections};
ALTER DATABASE ${name} ALLOW_CONNECTIONS true;
\\connect ${name}
${applicationPrivileges(id)}
ALTER ROLE ${name} IN DATABASE ${name} SET search_path = public;
`
    )
    if (result.startsWith("exhausted ")) return yield* refusal(result, connections)
    const accessible = yield* query(
      `SELECT 1 FROM pg_database WHERE datallowconn AND datname <> '${name}' AND (has_database_privilege('${name}',oid,'CONNECT') OR has_database_privilege('${name}_m',oid,'CONNECT')) LIMIT 1;
`
    )
    if (accessible) {
      return yield* new HostPrecondition({
        message: "The application role can connect to another database.",
        next: "Restrict public access to the other databases, then try again."
      })
    }

    // \password reads the new password twice from stdin, so these two calls cannot go through psql's SQL input.
    const setPassword = (role: string, secret: string) =>
      docker(
        [
          "exec",
          "-i",
          postgres,
          "psql",
          "-XwqAt",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          administrator,
          "-d",
          "postgres",
          "-c",
          "\\password " + role
        ],
        { input: secret + "\n" + secret + "\n" }
      )
    yield* setPassword(name + "_m", migrator)
    yield* setPassword(name, password)
    yield* query(
      `ALTER ROLE ${name} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE ${name}_m LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT ${migrationConnections};\n`
    )
  }
)

/**
 * Drop an application's database and both roles, disconnecting open sessions.
 * @stability unstable
 * @category provisioning
 * @since 0.0.1
 */
export const dropDatabase = (postgres: string, id: string) => {
  const name = databaseName(id)
  return psql(
    postgres,
    "postgres",
    `DROP DATABASE IF EXISTS ${name} WITH (FORCE);\nDROP ROLE IF EXISTS ${name};\nDROP ROLE IF EXISTS ${name}_m;\n`,
    { user: "postgres" }
  )
}

/**
 * Fail when a new application's database or roles already exist.
 * @stability unstable
 * @category provisioning
 * @since 0.0.1
 */
export const checkUnused = Effect.fnUntraced(function*(postgres: string, id: string) {
  const name = databaseName(id)
  const occupied = yield* psql(
    postgres,
    "postgres",
    `SELECT 1 FROM pg_database WHERE datname='${name}'
      UNION ALL SELECT 1 FROM pg_roles WHERE rolname IN ('${name}','${name}_m');`,
    { user: "postgres" }
  )
  if (occupied) {
    return yield* new ReviewChanged({
      message: "The new application's database or roles already exist. Review a new plan."
    })
  }
})
