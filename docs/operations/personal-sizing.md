# Size a personal host

For one owner and occasional guests, start with two vCPUs, 4 GiB RAM and SSD storage. Allow space for the live databases, a recovery copy and the next backup. Use 8 GiB if you expect several active apps or concurrent image processing. These are planning recommendations. The measurements below used a larger local Docker host.

Keep PostgreSQL dedicated to EnvoyOS. A managed installation runs one Core process, one PostgreSQL cluster and one process per app. Each app has a private database, runtime login and migration login. The engine owns a separate database in that same cluster. Its durable workflow tables and runner locks need different privileges from Core. No app needs another PostgreSQL container.

## Count connections

For a cluster with 100 connections and three PostgreSQL reserved slots, the default budget is

| Use                | Slots | When used                                                               |
| ------------------ | ----: | ----------------------------------------------------------------------- |
| PostgreSQL         |     3 | Emergency administration                                                |
| Core               |     8 | Includes one scheduler listener when enabled                            |
| Workflow engine    |     5 | Includes runner coordination                                            |
| Platform headroom  |    11 | Operator, diagnostics, backup, recovery, copy checks and short overlaps |
| Managed migrations |     2 | One app at a time across the cluster                                    |
| App runtimes       |    71 | Sum of approved limits, including stopped apps                          |

A small app starts at two, a standard app at three and a large app at five. A signed app recommendation takes precedence on install. One connection is practical only for a serial app without listeners or nested checkouts. With four for Tide, 22 standard apps fit the connection arithmetic. Memory or CPU may run out well before then.

Portable Compose calculates the platform allowance from the Core and engine limits plus 11 slots, with a minimum of 24. Increasing the allowance can recreate PostgreSQL. Check capacity first and plan for downtime.

On custom deployments count every Core process and every engine runner, including overlapping processes. Add their maximum pools and 11 slots for platform work. If that exceeds 24, increase the platform allowance before starting those processes. For example, two Core pools of eight and one engine pool of five need 32. As an administrator, run `ALTER DATABASE postgres SET envoyos.platform_connections = 32` on that cluster. The host reads the setting on the next inspection. The minimum is 24. Check [host health](host-health.md) and shrink app pools first if necessary. Custom processes and manual migrations outside the host must be budgeted separately.

## What happens under pressure

- Review checks the live budget. Approval and resizing check again under a PostgreSQL advisory lock. A new limit reserves capacity before the role can log in. Sessions above a reduced limit count until they leave. Stopping an app preserves its restart allowance.
- Install, update and restore claim the same Docker container name for the migration runner. If the CLI stops, the runner keeps its slot until it exits. Docker removes it on exit. Check the running migration before retrying. Resume an interrupted restore from its receipt. Copy checks run one at a time in PostgreSQL.
- The runtime limits worker claims to half the pool left after declared listeners and workflows, rounded down with a minimum of one. Independent scheduler passes can overlap. A job can also issue several queries at once. Finish transactions before calling external services. Keep batches small.
- Open **Host health** to identify the app. Compare pending checkouts and probe latency with active sessions and lock waits. Fix a blocking transaction first. With sustained checkout waits, reduce background concurrency before raising the app limit. Only increase the limit if the cluster can spare the slots. See [database timeouts](../platform/database.md#server-settings).
- Keep apps running when they own timers, inbound requests or worker claims. The host has no wake-on-request contract. It never suspends them automatically.

## Local measurements

On 16 December 2026 we ran Core with eight connections, the engine with five and Tide with four. The largest tested mix was one data app and ten idle SDK worker processes. Those workers used long polling without app databases. Ten full data apps would need additional memory and connections.

Five rounds opened Tide Home and followed a link to People in independent Chromium sessions for one owner. Every round overlapped imports, a thumbnail process in the Core container, logical backup streams and a new operator connection. All 75 navigations and 467 operator checks succeeded.

| Tide pool | Idle workers | Concurrent sessions | Action p95 | Cumulative checkout p95 per SQL response |
| --------: | -----------: | ------------------: | ---------: | ---------------------------------------: |
|         4 |           10 |                   1 |     1.00 s |                                    63 ms |
|         4 |           10 |                   4 |     2.19 s |                                   415 ms |
|         5 |           10 |                   1 |     1.17 s |                                   253 ms |
|         5 |           10 |                   4 |     4.48 s |                                   383 ms |
|         4 |            0 |                   1 |     1.02 s |                                   105 ms |
|         4 |            0 |                   4 |     5.40 s |                                   331 ms |

The four-connection run with ten workers reached 15 open clients, five active clients and two lock waiters. The account read at four sessions took 155 ms p95, including 128 ms p95 in checkouts. PostgreSQL still accepted operator sessions. The app pool can queue requests even when PostgreSQL has spare capacity.

The host had 11 logical CPUs. Core was capped at two CPUs and Tide at one. Host load rose during the trials, and the dataset grew. The results show what completed under contention. They cannot isolate the impact of an extra connection or predict VPS latency. Keep Tide at four unless local measurements justify a change.

### Idle cost

Each idle window lasted ten minutes. The candidate Core averaged 0.0456 CPU cores, within the 0.05 trial budget. Tide averaged 0.0040 and each worker used at most 0.0021, within the 0.01 trial budget per app. The earlier Core averaged 0.0411. The windows overlapped other tests on the machine. There is no evidence here of a CPU saving.

| Candidate           | Peak process RSS | Peak container anonymous memory | Container ceiling |
| ------------------- | ---------------: | ------------------------------: | ----------------: |
| Core                |          217 MiB |                         162 MiB |             1 GiB |
| Tide                |          157 MiB |                         100 MiB |           512 MiB |
| One idle SDK worker |       99–101 MiB |                       48–49 MiB |           512 MiB |

RSS includes shared mappings. Anonymous memory excludes the filesystem cache. Neither is a reservation. PostgreSQL, storage, the edge, Docker and the operating system need memory too.

The peak sampled Core connection count was eight, down from ten. The engine peaked at three, with 1,598 statements and 167 ms of database execution over ten minutes. Keep the engine isolated for workflow coordination. A separate startup trial with Core at five and the engine at three succeeded, but left less room for simultaneous work.
