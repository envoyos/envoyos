# @envoyos/operations

Read-only operational diagnostics for Console, the operator CLI and telemetry collection. It turns process counters, SQL gauges and optional Axiom queries into bounded panel summaries and record lists. It writes nothing except metrics.

## Modules

- [Summaries.ts](src/Summaries.ts): `read(apps, panel, window)` returns one `PanelSummary`. Each panel reads from one source: SQL gauges, Axiom, or this process's counters. A read times out after 4 seconds. A failed or empty source reads as `freshness: "unavailable"`, never as zeroes.
- [Gauges.ts](src/Gauges.ts): the SQL readers behind the `ai`, `database`, `events`, `storage`, `agents`, `mcp`, `notifications` and `integrations` panels. `collect(apps)` is the scheduler's `Telemetry.collect` task. It runs every 60 seconds when `TELEMETRY_ENDPOINT` is set and publishes the readings as `platform_*` gauges. Storage and AI totals refresh every 10 minutes.
- [Process.ts](src/Process.ts): `snapshot(panel, apps)` reads the instruments of the current process. Counters cover the process lifetime.
- [Diagnostics.ts](src/Diagnostics.ts): `read(selection, window)` returns logs, traces or a trace search. It reads local history when `TELEMETRY_PROVIDER=local`. Otherwise it reads Axiom, and only with `AXIOM_READ_TOKEN` set.
- [Axiom.ts](src/Axiom.ts): the fixed Axiom queries. Selectors are validated before they reach a query.
- [Health.ts](src/Health.ts): `deliveryHealth(window)` reports export and error-report counters without provider credentials.
- [Query.ts](src/Query.ts): `interval(window)` turns a named window (`5m`, `15m`, `1h`, `6h`, `24h`) into `{ from, to }` in Unix milliseconds.

Summaries and diagnostics run outside the request transaction (`outside` from `@envoyos/database/Isolation`). Configuration comes from `TelemetryConfig` in [@envoyos/telemetry](../telemetry/README.md).

## Tests

The package has no tests of its own. These cover it:

```sh
pnpm vitest run apps/server/test/unit/Telemetry.test.ts apps/server/test/integration/Diagnostics.test.ts
pnpm test:database apps/server/test/database/Telemetry.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker.

## Used by

Only `apps/server`: the [telemetry routes](../../apps/server/src/modules/telemetry/Http.ts), the [scheduler](../../apps/server/src/roles/Scheduler.ts), the [infrastructure check](../../apps/server/src/modules/workspace/Infrastructure.ts), the [terminal](../../apps/server/src/modules/identity/Terminal.ts) and the [operator commands](../../apps/server/src/TelemetryOperator.ts).
