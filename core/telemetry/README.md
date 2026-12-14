# Telemetry

Server processes attach trace IDs to requests and emit spans, logs and metrics. Console uses the configured reader to look up a request across services.

## Follow a slow request

1. Copy the `X-Trace-Id` response header from the browser network panel.
2. Open Traces in Console and select a time range that includes the request. Find the ID and expand its child spans.
3. Compare the parent duration with the start and end of each child. Concurrent spans overlap, so their durations can add up to more than the parent duration.

## Where to make changes

[Provider.ts](src/Provider.ts) selects how the installation reads and exports telemetry. [Telemetry.ts](src/Telemetry.ts) installs the tracer, structured logger, and OpenTelemetry exporter for a server process.

Register each fixed server log message and its operation in [Telemetry.ts](src/Telemetry.ts). Console reads the operation from local history or OTLP attributes. The logger replaces unrecognized message text with `runtime`.

Review new export fields in [Attributes.ts](src/Attributes.ts). Keep raw requests, credentials, and error payloads out of exported attributes. Browser collection lives in [telemetry-browser](../../packages/telemetry-browser/README.md).

## Check the result

Use Console Metrics to compare collector acknowledgements with failed exports. The owner endpoint `GET /system/telemetry/delivery?since=15m` reports process counters and recent internal errors independently of remote readers. Keep installation and request IDs in logs and traces. Metrics use bounded labels.

With a configured trace reader, run `pnpm traces inspect TRACE_ID --tree` from the repository root, replacing `TRACE_ID` with the header value. If no trace appears, check sampling, the query window and the reader credentials separately from export credentials.

The AI panel reports the highest percentage used across nonzero budget limits. Each limit counts settled charges and outstanding reservations for its configured application, agent, provider, role and model.

See [tracing](../../docs/operations/tracing.md) and the [behavior checks](../../apps/server/test/database/Telemetry.test.ts).
