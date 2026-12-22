/**
 * Rehearse extraction inside a restored cluster without contacting the original host.
 * @stability unstable
 * @since 0.0.1
 */
import { Release } from "@envoyos/applications/Release"
import { Clock, Effect, Schema } from "effect"
import { randomBytes } from "node:crypto"

import { applicationPrivileges, databaseName } from "./AppDatabase.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"

const reference = Schema.fromJsonString(Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  point: Schema.String.check(Schema.isUUID()),
  digest: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  version: Schema.NonEmptyString,
  files: Schema.Int,
  bytes: Schema.Int,
  registry: Schema.NonEmptyString
}))

// Hash each row before sorting so large values and customer content never reach the host.
// Use the runtime connection to prove actual read grants, with RLS filtering rejected.
const contents = `BEGIN READ ONLY;
SET LOCAL row_security = off;
SET LOCAL search_path = pg_catalog;
SET LOCAL TIME ZONE 'UTC';
SELECT format(
  'SELECT %L, count(*), encode(sha256(convert_to(coalesce(string_agg(h, '''' ORDER BY h), ''''), ''UTF8'')), ''hex'')
     FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text, ''UTF8'')), ''hex'') h FROM ONLY public.%I t) r',
  encode(sha256(convert_to(relname, 'UTF8')), 'hex'), relname)
FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' ORDER BY relname
\\gexec
COMMIT;
`

/**
 * Recover one application from a source installation into this one.
 * @internal
 */
export const recoverApplication = Effect.fn("Applications.recover")(
  function*({ slug, source, core }: { slug: string; source: string; core: string }) {
    const started = yield* Clock.currentTimeMillis
    if (
      !Schema.is(Release.fields.manifest.fields.id)(slug) || !/^[a-z][a-z_0-9]{0,62}$/.test(core) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(source)
    ) return yield* new HostUsage({ message: "Supply a valid application, container and database name." })

    const container = yield* docker(["inspect", "--type", "container", "--format", "{{.Id}}", source])
    const networks = yield* docker([
      "inspect",
      "--format",
      "{{range .NetworkSettings.Networks}}{{println .NetworkID}}{{end}}",
      container
    ])
    for (const network of networks.split("\n").filter(Boolean)) {
      const isolation = yield* docker([
        "network",
        "inspect",
        "--format",
        "{{.Driver}} {{.Internal}} {{len .Containers}}",
        network
      ])
      if (!isolation.startsWith("null ") && isolation !== "bridge true 1") {
        return yield* new RecoveryRefused({
          message: "Disconnect all other clients and use an isolated PostgreSQL restore network.",
          reason: "Unfenced"
        })
      }
    }

    const exec = ["exec", "-i", "-u", "postgres", container]
    const query = (database: string, sql: string, user = "postgres") =>
      docker([...exec, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", user, "-d", database], {
        input: sql,
        timeout: "2 hours"
      })
    const inspect = query(
      core,
      `SELECT json_build_object(
      'id', i.id, 'point', r.point, 'digest', i.digest, 'version', i.release->>'version',
      'files', count(o.id), 'bytes', coalesce(sum(o.bytes), 0),
      'registry', (SELECT encode(sha256(convert_to(jsonb_agg(to_jsonb(a) ORDER BY a.id)::text, 'UTF8')), 'hex')
                     FROM core.installations a))
    FROM core.installations i CROSS JOIN recovery.isolation r
    LEFT JOIN storage.objects o ON o.app=i.id::text AND o.deleted_at IS NULL
    WHERE r.id='installation' AND r.phase='restored'
      AND current_setting('workspace.isolated_restore', true)='on' AND current_setting('archive_mode')='off'
      AND i.slug='${slug}' AND i.release->'manifest'->>'id'=i.slug
      AND i.status='failed' AND NOT i.healthy AND i.credential IS NULL
      AND NOT EXISTS (SELECT FROM core.installation_operations WHERE installation=i.id)
    GROUP BY i.id, r.point;\n`
    )
    const before = yield* inspect
    const lock = yield* Schema.decodeUnknownEffect(reference)(before).pipe(
      Effect.mapError(() =>
        new RecoveryRefused({
          message: "Expected a prepared isolated restore and a quarantined application release.",
          reason: "Missing"
        })
      )
    )
    const runtime = databaseName(lock.id)
    const migrator = runtime + "_m"
    const target = runtime + "_restore_" + randomBytes(6).toString("hex")
    const permitted = yield* query(
      runtime,
      `SELECT 1 WHERE
      (SELECT count(*) FROM pg_roles WHERE rolname IN ('${runtime}','${migrator}') AND rolcanlogin
         AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))=2
      AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace
         AND relname='app_migrations' AND has_table_privilege('${runtime}',oid,'INSERT,UPDATE,DELETE'))
      AND NOT has_schema_privilege('${runtime}', 'public', 'CREATE')
      AND has_schema_privilege('${migrator}', 'public', 'CREATE')
      AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace
         AND relkind IN ('r','p','S') AND relowner <> '${migrator}'::regrole)
      AND NOT EXISTS (SELECT FROM pg_database WHERE datallowconn AND datname <> '${runtime}'
         AND (has_database_privilege('${runtime}',oid,'CONNECT') OR has_database_privilege('${migrator}',oid,'CONNECT')));\n`
    )
    if (permitted !== "1") {
      return yield* new RecoveryRefused({
        message: "Restore refused. Check application ownership and database isolation.",
        reason: "Unfenced"
      })
    }
    const original = yield* query(runtime, contents, runtime)
    if (!original) return yield* new HostStateInvalid({ message: "No application tables to verify." })

    yield* query(core, `CREATE DATABASE ${target} TEMPLATE template0 ALLOW_CONNECTIONS false;\n`)
    yield* Effect.gen(function*() {
      yield* query(
        core,
        `REVOKE ALL ON DATABASE ${target} FROM PUBLIC;
GRANT CONNECT ON DATABASE ${target} TO ${runtime}, ${migrator};
ALTER DATABASE ${target} ALLOW_CONNECTIONS true;\n`
      )
      yield* query(target, applicationPrivileges(lock.id))
      yield* docker([
        ...exec,
        "flock",
        "-w",
        "60",
        "/var/run/postgresql/envoyos-app-copy.lock",
        "sh",
        "-ec",
        `umask 077
dump=$(mktemp)
trap 'rm -f "$dump"' EXIT
pg_dump -w -Fc -U "$1" -d "$2" --no-owner --no-acl --schema=public -f "$dump"
pg_restore -w -U "$1" -d "$3" --no-owner --no-acl --single-transaction --strict-names --schema=public "$dump"`,
        "restore",
        migrator,
        runtime,
        target
      ], { timeout: "2 hours" })
      yield* query(
        target,
        `DO $$ BEGIN
        IF to_regclass('public.app_migrations') IS NOT NULL THEN
          REVOKE INSERT, UPDATE, DELETE ON public.app_migrations FROM ${runtime};
        END IF;
      END $$;\n`
      )
      if (original !== (yield* query(target, contents, runtime)) || before !== (yield* inspect)) {
        return yield* new ReviewChanged({ message: "Application content or installation references changed." })
      }
      yield* query(core, `ALTER DATABASE ${target} ALLOW_CONNECTIONS false;\n`)
    }).pipe(Effect.onExit((exit) =>
      exit._tag === "Failure"
        ? query(core, `DROP DATABASE ${target} WITH (FORCE);\n`).pipe(Effect.orDie)
        : Effect.void
    ))
    const rows = original.split("\n")
    return {
      ...lock,
      database: target,
      tables: rows.length,
      rows: rows.reduce((total, row) => total + Number(row.split("|")[1]), 0),
      durationMs: (yield* Clock.currentTimeMillis) - started
    }
  }
)
