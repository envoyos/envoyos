# Read a request waterfall

Copy the response's `X-Trace-Id`. Open **Traces** in Console or run one command below with a configured Tempo or Axiom reader. Replace `TRACE_ID` with the copied ID. The default window covers 24 hours. Omit `--tree` for JSON.

```sh
# From an operator checkout
pnpm traces inspect TRACE_ID --tree

# Inside the server container
node apps/server/bundle/Operator.js traces inspect TRACE_ID --tree
```

## Investigate a slow request

Start in Metrics and focus a chart. Use the arrow keys to move the shared time cursor. Home and End jump to the first and last buckets. Sampled traces can have different counts from request totals.

In Logs, select a time bucket and follow a trace ID. Collapse unrelated branches in the waterfall and select the slow span. The inspector shows the start offset, duration, fields, logs and related spans. Filter fields by name to find database timings. The Children bar counts overlapping direct children once and clips them to the parent. Self is the remaining observed duration. Missing children can inflate it. Check the sampling window and missing parents before blaming application code.

## Read CLI output

This local request used PostgreSQL and a fixture model provider.

```text
 +0ms  POST /alpha/ai/generate 26.10ms [Success] | SQL ×2 total 0.21ms max 0.12ms failed 0
 +3ms    AI.generate 22.97ms [Success]
 +3ms      AI.resolve 1.08ms [Success]
 +3ms        AI.profiles 0.87ms [Success] | SQL ×1 total 0.52ms max 0.52ms failed 0
 +5ms      AI.reserve 8.04ms [Success] | SQL ×7 total 2.45ms max 0.51ms failed 0
+14ms      AI.dispatch 9.96ms [Success]
+24ms      AI.settle 2.43ms [Success] | SQL ×1 total 2.22ms max 2.22ms failed 0
```

Offsets start at the first returned span. Durations include child work. SQL summaries count only statements assigned directly to that operation. The seven calls in AI.reserve took 2.45 ms combined. Overlapping calls can sum to more than wall time.

Routine transaction and driver spans stay out of the tree. A statement appears by verb, grouped under its nearest operation, only when it failed or reached `SLOW_QUERY_MS` (default 100). It is already included in the summary. Query text, arguments and result rows stay private. The pool checkout probe measures a reservation every 30 seconds on the scheduler. It does not measure the wait of each statement.

Event deliveries and agent attempts resume the submitting trace when its identifiers are valid. In Console, select a span to copy its IDs or follow its logs. Use Up and Down to move, Left and Right to fold or expand, and Home and End to jump. A missing parent can reflect window limits, sampling or retention. Clocks on different machines can disagree. The waterfall preserves the recorded times.

## Check delivery

**Metrics → Signal delivery** shows process counters since startup. Acceptance means the collector acknowledged those records. The counters include partial OTLP rejections, queue overflow and failed batches. The redaction count covers log messages replaced with `runtime`. Query access is separate. Check the provider's read credentials if exports succeed and charts show unavailable.

**Errors** shows the latest 100 internal reports in the selected window when `ERROR_PROVIDER=internal`, even with a remote collector. Local history holds 2,048 entries per signal in each process. Restarting clears it. A server cannot read another process's local history.

The request totals come from HTTP metrics or Axiom's HTTP logs. Local counters start at process launch. Activity charts use bounded samples and UTC times. Gaps mean no records were returned. Installed jobs use the combined concurrency limit of active job-enabled apps. Paired worker utilization divides active leases by online slots, capped by the lower of advertised and approved capacity. No slots means no utilization ratio.

`TRACE_SAMPLE` defaults to 0.25 (25%) on the server. Failed spans and slow queries skip sampling, so they are kept even when the rest of their trace is not. Query spans are kept only when they failed or took at least `SLOW_QUERY_MS`. Each request span still carries the SQL totals. Metrics are collected independently. Each export queue holds up to 512 records. Check dropped records and freshness after an outage. A shutdown flush cannot restore lost records.

File processors receive a W3C `traceparent` header. The server records a `Processing.request` span without the signed URL, query parameters, credentials or file contents. Installed workers continue the submitting trace when the lease carries a valid trace ID and parent span ID. The worker needs its own exporter if you want its local spans in a remote collector.
