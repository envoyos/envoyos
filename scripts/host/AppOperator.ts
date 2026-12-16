/**
 * Host-only Docker transport. Send credentials on stdin and never forward child output on failure.
 * @stability unstable
 * @since 0.0.1
 */
import { presets, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Effect, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { settings } from "./Environment.ts"
import { installation } from "./Installation.ts"

/** @internal */
export const docker = Effect.fnUntraced(function*(args: ReadonlyArray<string>, input?: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make("docker", args, {
    stdin: input === undefined ? "ignore" : Stream.make(Buffer.from(input)),
    stderr: "ignore"
  }))
  const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
  const code = yield* child.exitCode
  if (code !== 0) return yield* Effect.fail("Docker " + args[0] + " failed. Check the deployment and service logs.")
  return output.trim()
}, Effect.scoped)

/** @internal */
export const operatorHost = Effect.fn("Applications.operatorHost")(
  function*(project: string, domain: string, managed = false) {
    if (!project && !domain) {
      const host = yield* installation
      if (!host.state) return yield* Effect.fail("Deploy the host before installing applications.")
      project = host.config.project
      domain = host.config.domain
    }
    if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(project) || !Schema.is(settings.fields.domain)(domain)) {
      return yield* Effect.fail("Supply both --project and --domain for an external Compose deployment.")
    }
    const service = Effect.fnUntraced(function*(name: string) {
      const id = yield* docker([
        "ps",
        "--filter",
        "label=com.docker.compose.project=" + project,
        "--filter",
        "label=com.docker.compose.service=" + name,
        "--quiet",
        "--no-trunc"
      ])
      if (!/^[a-f0-9]{64}$/.test(id)) return yield* Effect.fail("Expected one running " + name + " in " + project + ".")
      return id
    })
    const server = yield* service("server")
    const request = Effect.fnUntraced(function*(body: object) {
      const output = yield* docker(
        ["exec", "-i", server, "node", "apps/server/dist/Operator.js", "applications"],
        JSON.stringify(body) + "\n"
      )
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(output.split("\n").at(-1)).pipe(
        Effect.mapError(() => "Unexpected application operator response.")
      )
    })
    return {
      issuer: "https://api." + domain,
      server,
      project,
      domain,
      request,
      managed,
      edge: service("edge"),
      postgres: service("postgres")
    }
  }
)

/** @internal */
export type OperatorHost = Effect.Success<ReturnType<typeof operatorHost>>

/** @internal */
export function databaseName(id: string) {
  return "app_" + Schema.decodeUnknownSync(Schema.String.check(Schema.isUUID()))(id).replaceAll("-", "").toLowerCase()
}

/** @internal */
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

const connectionGuard = (
  name: string,
  connections: number
) => `SELECT pg_advisory_lock(hashtext('envoyos.app.provision'));
SELECT coalesce(sum(rolconnlimit), 0) + ${connections} + 2 + 24
  + current_setting('superuser_reserved_connections')::int + current_setting('reserved_connections')::int
  > current_setting('max_connections')::int AS exhausted
FROM pg_roles WHERE rolname ~ '^app_[a-f0-9]{32}(_m)?$' AND rolconnlimit > 0
  AND rolname NOT IN ('${name}', '${name}_m')
\\gset
\\if :exhausted
\\echo exhausted
\\quit
\\endif
`

/** @internal */
export const updateConnections = Effect.fnUntraced(
  function*(postgres: string, id: string, connections: number, reviewOnly = false) {
    const name = databaseName(id)
    if (!Schema.is(ResourceLimits.fields.connections)(connections)) {
      return yield* Effect.fail("Invalid connection limit.")
    }
    const result = yield* docker(
      [
        "exec",
        "-i",
        postgres,
        "psql",
        "-XwqAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "postgres"
      ],
      connectionGuard(name, connections) +
        (reviewOnly ? "SELECT 1;\n" : `ALTER ROLE ${name} CONNECTION LIMIT ${connections};\n`)
    )
    if (result === "exhausted") return yield* Effect.fail("Insufficient PostgreSQL connections. Lower the app limit.")
  }
)

/** @internal */
export const provision = Effect.fn("Applications.provision")(
  function*(
    postgres: string,
    id: string,
    password: string,
    migrator: string,
    connections: number = presets.Standard.connections
  ) {
    if (!Schema.is(ResourceLimits.fields.connections)(connections)) {
      return yield* Effect.fail("Invalid connection limit.")
    }
    const name = databaseName(id)
    if (![password, migrator].every((value) => /^[a-f0-9]{64}$/.test(value))) {
      return yield* Effect.fail("Invalid local database secret.")
    }
    const psql = ["exec", "-i", postgres, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"]

    // CREATE DATABASE cannot run in a transaction. Keep new databases closed until PUBLIC has no rights.
    const result = yield* docker(
      psql,
      `${connectionGuard(name, connections)}SELECT 'CREATE DATABASE ${name} ALLOW_CONNECTIONS false' WHERE NOT EXISTS
    (SELECT FROM pg_database WHERE datname='${name}')\n\\gexec
SELECT 'CREATE ROLE ${name} NOLOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${name}')\n\\gexec
SELECT 'CREATE ROLE ${name}_m NOLOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${name}_m')\n\\gexec
REVOKE ALL ON DATABASE ${name} FROM PUBLIC;
GRANT CONNECT ON DATABASE ${name} TO ${name}, ${name}_m;
ALTER ROLE ${name} CONNECTION LIMIT ${connections};
ALTER ROLE ${name}_m CONNECTION LIMIT 2;
ALTER DATABASE ${name} ALLOW_CONNECTIONS true;
\\connect ${name}
${applicationPrivileges(id)}
ALTER ROLE ${name} IN DATABASE ${name} SET search_path = public;
`
    )
    if (result === "exhausted") {
      return yield* Effect.fail(
        "PostgreSQL has too few free connection slots. Review max_connections before adding another app."
      )
    }
    const accessible = yield* docker(
      psql,
      `SELECT 1 FROM pg_database WHERE datallowconn AND datname <> '${name}' AND (has_database_privilege('${name}',oid,'CONNECT') OR has_database_privilege('${name}_m',oid,'CONNECT')) LIMIT 1;
`
    )
    if (accessible) {
      return yield* Effect.fail(
        "The application role can connect to another database. Restrict public access before retrying."
      )
    }
    yield* docker([...psql, "-c", "\\password " + name + "_m"], migrator + "\n" + migrator + "\n")
    yield* docker([...psql, "-c", "\\password " + name], password + "\n" + password + "\n")
    yield* docker(
      psql,
      `ALTER ROLE ${name} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT ${connections};
ALTER ROLE ${name}_m LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2;\n`
    )
  }
)

/** @internal */
export const dropDatabase = (postgres: string, id: string) => {
  const name = databaseName(id)
  return docker(
    ["exec", "-i", postgres, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
    `DROP DATABASE IF EXISTS ${name} WITH (FORCE);\nDROP ROLE IF EXISTS ${name};\nDROP ROLE IF EXISTS ${name}_m;\n`
  )
}

/** @internal */
export const cleanupEmpty = Effect.fn("Applications.cleanupEmpty")(function*(postgres: string, id: string) {
  const name = databaseName(id)
  // Keep any database with application-owned objects, including migrations from a partial start.
  const owns = yield* docker(
    ["exec", "-i", postgres, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
    `SELECT 1 FROM pg_shdepend d JOIN pg_roles r ON r.oid=d.refobjid WHERE d.refclassid='pg_authid'::regclass
    AND d.deptype='o' AND d.classid <> 'pg_default_acl'::regclass AND r.rolname IN ('${name}','${name}_m') LIMIT 1;\n`
  )
  if (!owns) yield* dropDatabase(postgres, id)
})
