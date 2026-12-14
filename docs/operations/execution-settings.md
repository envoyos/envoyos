# Execution settings

Set these variables on the server and restart the affected processes. The scheduler, worker and combined server validate the polling and concurrency settings on startup. Use whole numbers within the listed ranges. Omit a variable to keep its default.

## Polling

| Variable              | Default (ms) |   Range (ms) | What runs                                                                    |
| --------------------- | -----------: | -----------: | ---------------------------------------------------------------------------- |
| `SCHEDULER_POLL_MS`   |         1000 |    250–10000 | Workflow, agent and automation scheduling                                    |
| `WORKER_POLL_MS`      |         1000 |     100–5000 | Cluster message polling                                                      |
| `DELIVERY_POLL_MS`    |         2000 |    250–60000 | Integration sync, webhooks, notifications and external search indexing       |
| `MAINTENANCE_POLL_MS` |        60000 | 10000–300000 | Expired attempts, agent memory cleanup, stale integrations and health checks |

Scheduler loops wait after each pass. Shorter waits increase database traffic. Each integration account keeps its 15-minute health check interval. Polling changes leave leases and retry rules in place.

## Throughput

| Variable                    | Default | Range | Limit per process                                                                                            |
| --------------------------- | ------: | ----: | ------------------------------------------------------------------------------------------------------------ |
| `AGENT_DISPATCH_BATCH_SIZE` |       4 |  1–16 | Agent jobs claimed and dispatched in parallel per pass                                                       |
| `INTEGRATION_CONCURRENCY`   |       2 |   1–8 | Parallel syncs and parallel health checks, counted separately. Each pass can claim twice this many accounts. |
| `WEBHOOK_CONCURRENCY`       |       4 |  1–16 | Webhooks claimed and sent in parallel per pass                                                               |
| `NOTIFICATION_CONCURRENCY`  |       4 |  1–16 | Parallel notification deliveries from a batch of up to 16                                                    |
| `SEARCH_BATCH_SIZE`         |      50 | 1–200 | Documents per batch sent to Meilisearch or Typesense                                                         |

The scheduler publishes one search batch per pass. Manual replay processes successive batches. The batch size leaves query result limits unchanged.

## PostgreSQL

Budget for both the [application pool](../platform/database.md#server-settings) and the [workflow engine](../execution/engine.md) on each process that runs them. Include overlapping replicas during upgrades and leave room for migrations.

| Engine setting           | Default    | Accepted values                 |
| ------------------------ | ---------- | ------------------------------- |
| `ENGINE_POOL_MAX`        | 8          | 3–64 connections                |
| `ENGINE_ACQUIRE_TIMEOUT` | 5 seconds  | Connection and checkout timeout |
| `ENGINE_IDLE_TIMEOUT`    | 60 seconds | Idle connection lifetime        |

Use Effect durations such as `250 millis` or `5 seconds` for both timeouts. Each must resolve to a whole number of milliseconds between 1 and 2147483647.
