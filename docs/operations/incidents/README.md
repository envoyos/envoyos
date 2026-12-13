# Respond to an Personal OS incident

Start with `pnpm telemetry doctor`. Record the affected service, app, revision, first failure and last healthy sample. Confirm that the dashboard time range includes both. A missing series can mean a stopped collector. Compare the external probe with internal health before restarting anything.

Grafana groups matching alerts by rule and app. Acknowledge the incident once. Preserve the original fingerprint and use a time-limited silence for planned maintenance. Record the action and recovery time. Check the recovery message and a successful operation before closing. See [monitoring](../monitoring.md) for delivery and access.

## Heartbeat

After a missing or old heartbeat, check external readiness and the telemetry dashboard. If the public probe fails, check the VPS, Dokploy, Traefik, edge routing, DNS and TLS. If requests succeed, check OTLP connectivity and the server role. Recover when the heartbeat remains younger than 90 seconds.

## Collection

Check scheduler logs, database availability and read-only gauge collection. Compare the heartbeat timestamp with the last gauge timestamp. Recover when the latter is younger than two minutes and panel data returns.

## Delivery

Inspect collector memory pressure, queue depth, rejected batches and backend availability. Verify endpoint credentials without printing them. Reduce trace sampling during overload. Confirm five minutes without new losses and a recent signal in each destination. Record any gap.

## Errors

Check the affected app's 5xx rate and release. Follow a failing trace to the database, workflow or provider. Roll back a confirmed regression through the release procedure. Confirm a successful request and a five-minute error rate at or below 5% with enough traffic to judge.

## Latency

Compare P95 latency with the previous release and inspect slow requests by operation. Check pool waits and external dependencies. Separate streaming routes from interactive work. Confirm P95 returns to one second or less.

## Pool

Inspect active connections, lock waits and long transactions in PostgreSQL. Pause competing imports or reduce worker concurrency. Avoid raising connection limits without a memory estimate. Confirm utilization falls to 85% or less.

## Queue

Check the scheduler, oldest due workflow, leases and pending approvals. Resolve the blocked dependency before replay. Reconcile uncertain external actions first. Confirm the oldest due job falls below a minute and new jobs complete.

## Events

Identify the affected subscriber and inspect its last failed delivery. Restore its dependency and check the retry queue. Follow the next attempt to completion. Confirm the oldest pending event is younger than a minute.

## Offline

Check the machine heartbeat, network and runner registration. Drain work from a host under maintenance. Verify that the stale machine count returns to zero and an assigned task finishes.

## Budget

Inspect `pnpm ai costs` and `pnpm ai requests`. Compare settled spending and open reservations with the active limits. Stop unnecessary automation. Confirm usage falls below 80% after settlement or the period rolls over.

## Exhausted

Pause new expensive work. Reconcile uncertain charges against provider records. Require an explicit owner decision before increasing a budget. Confirm the limit has headroom before resuming jobs.

## Credentials

Open the affected connection in the owner session. Check its binding and authorization state. Refresh or reconnect through the provider flow. Keep credentials out of notes. Confirm a successful read and no expiring or rejected credentials.

## CPU

Compare container CPU against request volume and queue activity. Reduce expensive background work or concurrency. Verify sustained utilization at or below 90% and normal interactive latency.

## Memory

Check available memory, container working sets and restart history. Reduce parallel work and telemetry buffers. Check for out-of-memory exits. Confirm available memory exceeds 10% and restart counts stabilize.

## Disk

Compare the sizes of PostgreSQL, object storage, telemetry, backups and release images. Adjust retention or expand storage. Confirm consumption falls to 80% or less and free space covers the next backup.

## Full

Pause large writes and protect PostgreSQL headroom. Expand capacity or move verified disposable artifacts. Never delete active database, WAL or telemetry files by hand. Clear the critical threshold at 90%, then follow the disk warning procedure.

## Backup

When backup reporting is enabled, inspect the last completed backup and WAL archive age. Check destination credentials and capacity. Follow the [recovery procedure](../recovery.md). Check for a missing archive segment before deleting anything. Confirm WAL is less than 15 minutes old, the joint point is under 26 hours old and the last drill succeeded within eight days. If the reader cannot verify a file, preserve the previous point and investigate the missing IDs privately.
