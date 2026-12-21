# Execution settings

Set these variables on the server and restart the affected processes. The scheduler, worker and combined server validate the scheduling and concurrency settings on startup. Use whole numbers within the listed ranges. Omit a variable to keep its default.

## Scheduling

One scheduler runs every durable job as a task. Each task records when its next row becomes due and sleeps until then. Inserts wake the matching task after commit through PostgreSQL NOTIFY. Maintenance tasks run on fixed intervals: retention every hour, memory and integration cleanup every 10 minutes, and telemetry and backup checks every minute when configured.

| Variable                | Default (ms) |   Range (ms) | Effect                                                         |
| ----------------------- | -----------: | -----------: | -------------------------------------------------------------- |
| `SCHEDULER_IDLE_MAX_MS` |       300000 | 5000–3600000 | Longest an idle task sleeps while LISTEN is connected          |
| `SCHEDULER_FALLBACK_MS` |         5000 |    500–60000 | Longest an idle task sleeps while LISTEN is down or turned off |
| `WORKER_POLL_MS`        |         5000 |     100–5000 | Cluster message polling                                        |
| `ENGINE_REFRESH_MS`     |         5000 |   1000–15000 | Cluster shard assignment polling                               |

Both cluster intervals only bound idle engine database load. A dispatch to a live runner goes over the runner socket and starts within milliseconds. After a runner dies, its shards move to another runner once their 30-second lock expires and the next assignment poll runs, so `ENGINE_REFRESH_MS` adds to the failover pause.

Work written without a wake trigger waits up to `SCHEDULER_IDLE_MAX_MS`. Resuming an automation rule, changing an event subscriber's mode, resuming or refreshing a sync and revoking an invitation each wake their task at once.

By default, each process with a pool larger than one reserves one PostgreSQL session for LISTEN. Set `SCHEDULER_NOTIFICATIONS=false` for transaction pooling. Every task then rechecks at least every `SCHEDULER_FALLBACK_MS`.

A failed task retries after 1 second, doubling up to the idle limit, with 20% jitter. Other tasks keep running. Each integration account keeps its 15-minute health check interval.

### Tasks and metrics

The scheduler runs as the `workspace.scheduler` cluster singleton. If its process dies, another scheduler process takes over after the 30-second shard lock expires, with every task due.

| Task                                                                                                                                 | Runs                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `Workflows.expire`, `Workflows.recoverInstalled`, `Workflows.recover`, `Workflows.sweep`, `Workflows.schedules`, `Workflows.deliver` | When woken or due                                                                                  |
| `Agents.expire`, `Agents.dispatch`, `Agents.join`, `Agents.claim`                                                                    | When woken or due                                                                                  |
| `Events.search`, `Events.searchRebuild`, `Events.live`, `Events.webhooks`, `Events.inbox`                                            | When woken or due                                                                                  |
| `Automations.tick`, `ToolFlows.tick`, `Integrations.sync`, `Webhooks.poll`, `Notifications.poll`                                     | When woken or due                                                                                  |
| `Storage.move`, `Search.publish`                                                                                                     | When woken. `Storage.move` needs `STORAGE_DIRECTORY` and `Search.publish` an external search index |
| `Retention.run`                                                                                                                      | Every hour                                                                                         |
| `Memory.expire`, `Integrations.recover`, `Integrations.health`                                                                       | Every 10 minutes                                                                                   |

Each pass runs in a span named after its task. The metrics carry a `task` attribute:

| Metric                              | Kind    | Meaning                                                    |
| ----------------------------------- | ------- | ---------------------------------------------------------- |
| `platform_scheduler_lag_ms`         | Gauge   | How late the last pass started after it became due         |
| `platform_scheduler_passes_total`   | Counter | Passes, with `outcome` set to `worked`, `idle` or `failed` |
| `platform_scheduler_failures_total` | Counter | Failed passes                                              |

`Telemetry.collect` runs every minute when `TELEMETRY_ENDPOINT` is set. `Recovery.health` also needs `BACKUP_ENABLED=true`, and `Recovery.reports` runs every minute when `BACKUP_REPORTS` is set.

A failed pass also logs `<task> failed` with its cause.

## Installed workers

An installed app's worker holds one claim request open while it has free slots. When the first check finds no work, Core streams a space as a keepalive pulse at once and then every 20 seconds, or every half of `HTTP_IDLE_TIMEOUT_MS` when that is shorter. Core checks the database again when the app's queue changes or a queued run or interval window becomes due, and answers with the work it finds. Otherwise it answers with an empty reply when the hold ends, and the worker claims again.

| Variable               | Default (ms) |   Range (ms) | Effect                                   |
| ---------------------- | -----------: | -----------: | ---------------------------------------- |
| `WORKER_CLAIM_HOLD_MS` |       240000 | 30000–600000 | Longest an empty worker claim stays open |

The runtime reads the hold from the `x-envoyos-claim-hold-ms` reply header and waits 30 seconds longer before it gives up on a claim. Run the same release of Core and the app runtime.

Every proxy between the worker and Core must stream responses. Caddy, as configured for the edge and the private issuer gateway, passes each pulse through at once. If a proxy buffers responses or ends them after a fixed time, set `WORKER_CLAIM_HOLD_MS` below that limit. A grant change wakes the installation's parked claims. A claim outside the dispatch window parks until the window opens.

## Throughput

| Variable                    | Default | Range | Limit per process                                                                                            |
| --------------------------- | ------: | ----: | ------------------------------------------------------------------------------------------------------------ |
| `AGENT_DISPATCH_BATCH_SIZE` |       2 |  1–16 | Agent jobs claimed and dispatched in parallel per pass                                                       |
| `INTEGRATION_CONCURRENCY`   |       2 |   1–8 | Parallel syncs and parallel health checks, counted separately. Each pass can claim twice this many accounts. |
| `WEBHOOK_CONCURRENCY`       |       2 |  1–16 | Webhooks claimed and sent in parallel per pass                                                               |
| `NOTIFICATION_CONCURRENCY`  |       2 |  1–16 | Parallel notification deliveries from a batch of up to 16                                                    |
| `SEARCH_BATCH_SIZE`         |      50 | 1–200 | Documents per batch sent to Meilisearch or Typesense                                                         |

The scheduler runs at most half the application pool's tasks at once, after subtracting a LISTEN connection, rounded down with a minimum of one. The same cap limits each agent, integration, webhook and notification pass. With eight connections and a listener, at most three tasks run at once.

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
