# @envoyos/telemetry

The server's tracer, structured logger, OTLP export and defect reporting. Every server process installs it once. Without a collector it keeps a bounded local history that Console and the operator CLI can read. Browser collection lives in [@envoyos/telemetry-browser](../../packages/telemetry-browser/README.md).

## Modules

- [Telemetry.ts](src/Telemetry.ts): `telemetry({ revision, role })` is the layer that installs the tracer, the logger and the exporter. It also provides `TelemetryConfig`. `observeHttp` records route templates and status classes without caller identifiers. The module holds the registry of fixed log messages and the operation each one maps to. A message missing from it is exported as `runtime`, so register every new log message there.
- [TelemetryConfig.ts](src/TelemetryConfig.ts): every setting, read once when the layer builds. The main ones are `TELEMETRY_PROVIDER` (`local` or `axiom`, default `local`), `TELEMETRY_ENDPOINT`, `LOG_LEVEL`, `TELEMETRY_LOG_LEVEL`, `HTTP_LOG_MODE`, `TRACE_SAMPLE` (default 0.25), `TELEMETRY_EXPORT_PER_MINUTE`, `ERROR_PROVIDER` (`internal`, `sentry` or `axiom`) and the `AXIOM_*` datasets and tokens. The TSDoc on `TelemetryConfig` lists them all.
- [tracing/Waterfall.ts](src/tracing/Waterfall.ts): the tracer. It keeps domain operations as spans, charges routine query time to the nearest visible span and samples by `TRACE_SAMPLE`.
- [Background.ts](src/Background.ts): scheduler tasks and their spans, kept apart from request work.
- [export/Delivery.ts](src/export/Delivery.ts) and [export/Metrics.ts](src/export/Metrics.ts): bounded OTLP batches outside request lifetimes. Only EnvoyOS instruments are exported.
- [Attributes.ts](src/Attributes.ts): the bounded fields an export may carry. Never add request objects, credentials or Effect causes.
- [Local.ts](src/Local.ts): `LocalHistory`, the in-process ring of spans, logs and faults used when there is no collector.
- [Records.ts](src/Records.ts): the record shape and limits shared by local and hosted reads.
- [errors/Reporter.ts](src/errors/Reporter.ts): `ErrorReporter` and `reportCause`. Faults go to local history, Sentry or Axiom with no user identity, message or request context. [errors/Location.ts](src/errors/Location.ts) resolves frames from private source maps (`ERROR_MAPS`).
- [Monitoring.ts](src/Monitoring.ts): requests to fixed monitoring destinations with size, timeout and redirect limits.
- [LogPolicy.ts](src/LogPolicy.ts): `httpLog`, the request summary policy behind `HTTP_LOG_MODE` and `HTTP_SLOW_MS`.

Metrics use bounded labels. Keep installation and request IDs in logs and traces, not in metric labels.

## Inspect a trace

Copy the `X-Trace-Id` response header and open Traces in Console. On an installed host the operator CLI reads the same data:

```sh
envoyos operator traces inspect TRACE_ID --tree
```

Hosted reads need `AXIOM_READ_TOKEN`. It is separate from the export credentials, so check both when a trace is missing.

## Tests

The package has no tests of its own. These cover it:

```sh
pnpm vitest run apps/server/test/unit/Telemetry.test.ts apps/server/test/unit/LogMessages.test.ts apps/server/test/integration/ErrorReports.test.ts
pnpm test:database apps/server/test/database/Telemetry.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker.

## Used by

`apps/server`, which installs the layer in [main.ts](../../apps/server/src/main.ts), and [@envoyos/operations](../operations/README.md), which reads local history and Axiom.
