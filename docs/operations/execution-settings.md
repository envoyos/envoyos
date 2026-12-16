# Execution settings

Set these variables on the server and restart the affected processes. The scheduler, worker and combined server validate the polling and concurrency settings on startup. Use whole numbers within the listed ranges. Omit a variable to keep its default.

## Polling

| Variable              | Default (ms) |   Range (ms) | What runs                                                                    |
| --------------------- | -----------: | -----------: | ---------------------------------------------------------------------------- |
| `SCHEDULER_POLL_MS`   |         1000 |    250–10000 | Workflow, agent and automation scheduling                                    |
| `WORKER_POLL_MS`      |         1000 |     100–5000 | Cluster message polling                                                      |
| `DELIVERY_POLL_MS`    |         2000 |    250–60000 | Integration sync, webhooks, notifications and external search indexing       |
| `MAINTENANCE_POLL_MS` |        60000 | 10000–300000 | Expired attempts, agent memory cleanup, stale integrations and health checks |

Empty workflow, agent, automation, event, webhook, notification and sync polls double their wait up to `IDLE_POLL_MAX_MS` (default 5000, range 500–60000). The wait never drops below the configured base interval unless a notification arrives. Work resets the delay. Longer waits can delay scheduled work, retries and recovery from missed notifications.

By default, each scheduler with a pool larger than one reserves one PostgreSQL session for LISTEN. Inserts wake the relevant idle queue after commit. Set `SCHEDULER_NOTIFICATIONS=false` for transaction pooling. Timed polls continue with or without a listener.

Scheduler loops wait after each pass. Shorter waits increase database traffic. Each integration account keeps its 15-minute health check interval. Polling changes leave leases and retry rules in place.

## Throughput

| Variable                    | Default | Range | Limit per process                                                                                            |
| --------------------------- | ------: | ----: | ------------------------------------------------------------------------------------------------------------ |
| `AGENT_DISPATCH_BATCH_SIZE` |       2 |  1–16 | Agent jobs claimed and dispatched in parallel per pass                                                       |
| `INTEGRATION_CONCURRENCY`   |       2 |   1–8 | Parallel syncs and parallel health checks, counted separately. Each pass can claim twice this many accounts. |
| `WEBHOOK_CONCURRENCY`       |       2 |  1–16 | Webhooks claimed and sent in parallel per pass                                                               |
| `NOTIFICATION_CONCURRENCY`  |       2 |  1–16 | Parallel notification deliveries from a batch of up to 16                                                    |
| `SEARCH_BATCH_SIZE`         |      50 | 1–200 | Documents per batch sent to Meilisearch or Typesense                                                         |

The scheduler caps each agent, integration, webhook and notification pass at half the application pool after subtracting a LISTEN connection, rounded down with a minimum of one. Separate passes can overlap. With eight connections and a listener, each pass can run at most three tasks at once.

The scheduler publishes one search batch per pass. Manual replay processes successive batches. The batch size leaves query result limits unchanged.

## PostgreSQL

Budget for both the [application pool](../platform/database.md#server-settings) and the [workflow engine](../execution/engine.md) on each process that runs them. Include overlapping replicas during upgrades and leave room for migrations.

| Engine setting             | Default    | Accepted values                 |
| -------------------------- | ---------- | ------------------------------- |
| `ENGINE_POOL_MAX`          | 5          | 3–64 connections                |
| `ENGINE_ACQUIRE_TIMEOUT`   | 5 seconds  | Connection and checkout timeout |
| `ENGINE_STATEMENT_TIMEOUT` | 15 seconds | Per SQL statement               |
| `ENGINE_IDLE_TIMEOUT`      | 60 seconds | Idle connection lifetime        |

Use Effect durations such as `250 millis` or `5 seconds` for these timeouts. Each must resolve to a whole number of milliseconds between 1 and 2147483647.

## Measure idle CPU

Let the server finish startup and close active Console tabs. Run `bash scripts/dev/IdleCpu.sh SERVER_CONTAINER 60` on a Docker host with cgroup v2. Keep the workload, role, health check interval and CPU allocation the same between samples. The average includes container probes and excludes PostgreSQL and other containers. The percentage uses all CPUs visible to the Docker daemon.
