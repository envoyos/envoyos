# Read a request waterfall

Copy `X-EnvoyOS-Trace-Id` from the API response. In the configured owner environment run `pnpm traces inspect <trace-id> --tree`. In the server container use `node apps/server/dist/Operator.js traces inspect <trace-id> --tree`. Omit `--tree` for JSON. The default window is 24 hours. The operator needs a configured Tempo or Axiom reader.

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

Routine transaction and driver spans stay out of the tree. Sampled HTTP traces include each statement by verb, grouped under its nearest operation. Outside requests a failed statement or one reaching `ENVOYOS_SLOW_QUERY_MS` (default 100) also appears by verb in sampled traces. It is already included in the summary. Query text, arguments and result rows stay private. The pool checkout probe measures a reservation every 30 seconds on the scheduler. It does not measure the wait of each statement.

Workflow attempts, event deliveries and agent runs link to their originating spans. Open the link in the trace backend to follow a retry. Missing parents appear as roots in the CLI. Sampling or retention can remove a linked trace.

`ENVOYOS_TRACE_SAMPLE` defaults to 1 (100%) in both Dokploy profiles. Sampling applies to failed traces too. Metrics are collected independently. Each export queue holds up to 512 records. Check dropped records and freshness after an outage. A shutdown flush cannot restore lost records.
