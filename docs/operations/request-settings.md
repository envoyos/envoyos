# Request and telemetry settings

Open **Services** in Console. Fresh installations keep diagnostics and cached reads in memory. Under **Cache and telemetry**, choose how many recent records to keep per local history and how many records the server may export per minute. Review the changes and approve the server restart. Restarting clears in-memory history and delivery counters.

To export to Axiom, enter the region, three datasets and separate ingest and query tokens. Testing or saving sends a synthetic log, span and metric point. The server checks ingestion and looks up the generated trace ID in both query datasets. This consumes a small amount of provider quota. Console shows dropped records even if the collector is unreachable. Disable Axiom to resume local history. Set remote retention in Axiom.

For private Valkey, the agent creates an internal Docker network and starts a cache with a 128 MiB memory limit and no published port. The server generates the password and seals it with the installation key. A failed connection check restores the previous settings. Switching back to memory removes the Console-managed cache. Any cache provisioned separately by Compose remains under Compose control.

For advanced deployment defaults, set the variables below on the server and restart it. Console limits override the deployment defaults. Keep API replicas consistent.

## Choose what to log

Production (`ENVIRONMENT=production`) records slow and failed HTTP requests by default. Other environments log all admitted requests. Health probes skip request summaries. A low-volume production example follows.

```dotenv
LOG_LEVEL=INFO
TELEMETRY_LOG_LEVEL=WARN
HTTP_LOG_MODE=slow-or-failed
HTTP_SLOW_MS=1000
TRACE_SAMPLE=0.25
```

- `LOG_LEVEL` controls stdout. `TELEMETRY_LOG_LEVEL` controls local diagnostic history or remote log export and defaults to the stdout threshold. Both accept INFO, WARN, ERROR, FATAL or OFF. The default stdout level is INFO.
- `HTTP_LOG_MODE` accepts all, slow-or-failed, failures or off. A 5xx summary is Error. A 4xx summary or slow success is Warn. Other successes are Info. The failures mode ignores slow successes. The off mode skips summaries. Exception reporting and separate operational logs still follow their own policies.
- `HTTP_SLOW_MS` accepts 1–600000 milliseconds. The default is 1000. Sampling traces with `TRACE_SAMPLE` (0–1, default 0.25) does not sample the request counters or log entries, and it never drops a failed span or a slow query. The server keeps a query span only when it failed or took at least `SLOW_QUERY_MS`, default 100. Its request span still counts every query.

For full Axiom windowed request totals use `HTTP_LOG_MODE=all` and `TELEMETRY_LOG_LEVEL=INFO` and preserve Info in the collector. With server filtering the Console uses process lifetime counters for those totals. The server cannot detect downstream filters. Always check the displayed scope. The collector may discard records after they leave the process.

## Bound work and memory

| Setting                     |  Default | Accepted range                                                                |
| --------------------------- | -------: | ----------------------------------------------------------------------------- |
| TELEMETRY_HISTORY_SIZE      |     2048 | 100–50000 entries per local history                                           |
| TELEMETRY_EXPORT_PER_MINUTE |    60000 | 1–1000000 records per process per UTC minute, split by signal (below)         |
| TELEMETRY_BATCH_SIZE        |      512 | 1–4096 buffered logs or spans per signal                                      |
| TELEMETRY_FLUSH_MS          |     1000 | 100–60000                                                                     |
| TELEMETRY_METRICS_MS        |    15000 | 1000–600000                                                                   |
| HTTP_MAX_CONCURRENCY        |       64 | 1–4096 concurrent requests per API process                                    |
| HTTP_BODY_BUDGET_BYTES      | 67108864 | 1048576–1073741824 request body bytes held at once per API process            |
| HTTP_REQUEST_TIMEOUT_MS     |    15000 | 100–600000 for receiving a request                                            |
| HTTP_HEADERS_TIMEOUT_MS     |    10000 | 100 through the request timeout. The default is capped at the request timeout |
| HTTP_IDLE_TIMEOUT_MS        |    30000 | 100–600000 for idle sockets                                                   |
| HTTP_DRAIN_TIMEOUT_MS       |     5000 | 100–600000 for graceful shutdown                                              |
| HTTP_READY_TIMEOUT_MS       |     1000 | 100–600000 for the database probe                                             |

A route reads a large body only when the request carries its credential form, such as a bearer token, a session cookie or a signed grant. Other requests may send 64 KiB. A larger declared body gets 413 before it is read. An admitted body takes its declared size from `HTTP_BODY_BUDGET_BYTES`. A request that cannot get room within 1 second gets 503 with `retry-after: 1`.

`TELEMETRY_EXPORT_PER_MINUTE` gives logs and traces 40% each and metric points 20%, with at least 1,000 metric points. A burst in one signal cannot spend another's share. The heartbeat point always exports.

Remote exporter settings apply only when exporting. Larger batches use more memory. A full queue drops observations. Longer metric intervals can make dashboards stale. Keep the drain timeout below the container shutdown grace period and the probe timeout below the health check timeout.

## Set per-minute budgets

Use `RATE_LIMIT_PROVIDER=memory`, `postgres` or `valkey`. Each budget accepts 1–1000000 requests per minute and applies per client. Each class also has an aggregate budget of ten times its limit. Memory counters are per process. Valkey shares both counters across replicas. Postgres shares the per-client counter and keeps the aggregate per process, so each request writes only its client's row. If the shared counter cannot be reached, including before Valkey's first connection, a request gets 503 `Unavailable` with `retry-after: 1`.

```dotenv
RATE_LIMIT_READ_RPM=600
RATE_LIMIT_BOOTSTRAP_RPM=120
RATE_LIMIT_WRITE_RPM=120
RATE_LIMIT_WORKER_RPM=1200
RATE_LIMIT_DOCS_RPM=60
RATE_LIMIT_SECURITY_RPM=30
RATE_LIMIT_WEBHOOKS_RPM=120
RATE_LIMIT_MCP_RPM=120
RATE_LIMIT_OAUTH_RPM=30
RATE_LIMIT_INSTALLED_RPM=1200
RATE_LIMIT_CLIENT=peer
```

Each budget applies per client. A second ceiling of ten times the budget applies across clients. Rejected requests from one client do not consume that shared allowance. Webhooks, MCP and installed app traffic have separate budgets. The `/oauth/*` authorize and token endpoints have their own smaller budget, because an anonymous authorize request can make the server fetch a client document.

Home and Console share a separate budget for their two bootstrap routes. Opening either page can still verify the session when other reads are limited. Local development with fixtures on a `.localhost` domain defaults to 1,800 reads per minute for rapid reloads. An explicit `RATE_LIMIT_READ_RPM` takes precedence.

The default `peer` uses the socket address and ignores forwarded headers. Behind a proxy, visitors can share that address. Choose `forwarded` only when the API is reachable exclusively through a trusted proxy that writes the last X-Forwarded-For address. For a Cloudflare Tunnel with no direct origin access, use `cloudflare` if every request passes through Cloudflare and the edge preserves CF-Connecting-IP. Missing or invalid values fall back to the peer. The server uses an address digest for counters.

The security bucket covers sign-in begin, finish, inspection and approval. Independent durable limits still apply to sensitive commands. A rejected budget returns HTTP 429 with Retry-After. A saturated concurrency limit returns HTTP 503.
