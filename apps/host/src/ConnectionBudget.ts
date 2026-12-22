/**
 * Cluster-wide admission for managed application pools and the shared migration runner.
 * @stability unstable
 * @since 0.0.1
 */
import { CapacityExceeded } from "./HostError.ts"

/**
 * Connections the migration runner holds while it runs.
 * @internal
 */
export const migrationConnections = 2

// A lower role limit does not disconnect existing sessions. Keep charging them until they drain.
const capacity = `WITH limits AS (
  SELECT current_setting('max_connections')::int AS maximum,
    current_setting('superuser_reserved_connections')::int + current_setting('reserved_connections')::int AS reserved,
    greatest(24, nullif(current_setting('envoyos.platform_connections', true), '')::int) AS platform,
    ${migrationConnections} AS migrations
), pools AS (
  SELECT rolname, rolconnlimit, count(pid) AS opened,
    greatest(CASE WHEN rolconnlimit < 0 THEN maximum ELSE rolconnlimit END, count(pid)) AS slots
  FROM pg_roles CROSS JOIN limits LEFT JOIN pg_stat_activity ON usesysid = pg_roles.oid
  WHERE rolname ~ '^app_[a-f0-9]{32}$'
  GROUP BY rolname, rolconnlimit, maximum
), allocated AS (
  SELECT limits.*, coalesce((SELECT sum(slots) FROM pools), 0) AS applications FROM limits
), budget AS (
  SELECT *, maximum - reserved - platform - migrations - applications AS available FROM allocated
)`

/**
 * SQL that reports the PostgreSQL connection budget.
 * @internal
 */
export const budgetSql = `${capacity}
SELECT * FROM budget`

// Acquire the session lock in a separate statement so the next snapshot sees the previous admission.
/**
 * SQL that admits an app role's connection limit under the provisioning lock.
 * @internal
 */
export const connectionGuard = (
  name: string,
  connections: number
) => `SET lock_timeout = '10s';
SELECT pg_advisory_lock(hashtext('envoyos.app.provision'));
${capacity}
SELECT available + coalesce(slots, 0) AS allowance,
  greatest(${connections}, opened) > available + coalesce(slots, 0)
    AND (rolconnlimit IS NULL OR ${connections} > rolconnlimit) AS exhausted
FROM budget LEFT JOIN pools ON rolname = '${name}'
\\gset
\\if :exhausted
\\echo exhausted :allowance
\\quit
\\endif
`

/**
 * The failure for a connection request the budget cannot admit.
 * @internal
 */
export const refusal = (result: string, requested: number) => {
  const available = Math.max(0, Number(result.slice("exhausted ".length)))
  return new CapacityExceeded({
    message: `PostgreSQL can allocate ${available} connections to this app. Requested ${requested}. ` +
      "Lower the app limit or reduce another pool.",
    required: requested,
    available
  })
}
