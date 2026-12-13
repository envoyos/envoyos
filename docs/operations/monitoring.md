# Monitor EnvoyOS

On a shared VPS with about 4 GB free, use [Dokploy](dokploy.md) with local structured logs or the Axiom collector. Run the full private stack on a larger machine. The server keeps serving requests during an exporter outage. Bounded queues can drop observations. Check the age of the last sample and the drop counters before interpreting a quiet dashboard.

## Choose an export destination

Set `ENVOYOS_TELEMETRY_PROVIDER` on the server. Choose one of these values.

- `local` keeps the latest 2,048 sanitized log entries and 2,048 sampled spans in memory per process. Restarts clear them. Counters and latency cover the process lifetime. This mode ignores remote endpoints and tokens.
- `grafana` reads `ENVOYOS_PROMETHEUS_URL`, `ENVOYOS_LOKI_URL` and `ENVOYOS_TEMPO_URL` from the private network.
- `axiom` reads logs, traces and request summaries with `ENVOYOS_AXIOM_READ_TOKEN`. Give it read access to the logs and traces datasets only. The overview, application and authentication summaries aggregate HTTP logs over the selected window. Other instruments use process counters. Without a read token, the server can export to Axiom and show process counters. Hosted log and trace queries require the token.

Installation panels still read the database. Console shows the source and freshness of each result. Leaving the selector unset preserves endpoint and token discovery for existing deployments.

Both remote modes require `ENVOYOS_TELEMETRY_ENDPOINT`. Choose one matching Compose overlay per installation. Both set the server's OTLP HTTP base address to `http://collector:4318`. They receive application logs once. Do not also forward the same container stdout to that destination.

### Axiom

1. Use [Axiom's OpenTelemetry setup](https://axiom.co/docs/send-data/opentelemetry) to create three datasets in one region. Use Events for logs and traces and Metrics for metrics. An ingestion token should write only to these datasets.
2. Put the token alone in `/run/envoyos/axiom_token` on the host. Restrict the parent directory and grant the collector's UID 10001 read access to the file. Override the host path with `ENVOYOS_AXIOM_TOKEN_FILE` if needed.
3. Set `ENVOYOS_AXIOM_DOMAIN` to the dataset edge hostname, such as `us-east-1.aws.edge.axiom.co` or `eu-central-1.aws.edge.axiom.co`. Verify it against the selected deployment before starting. Supply the dataset names in `ENVOYOS_AXIOM_LOGS`, `ENVOYOS_AXIOM_TRACES` and `ENVOYOS_AXIOM_METRICS`.
4. Select `infrastructure/compose.dokploy.axiom.yaml` in Dokploy. For an existing Compose installation, append `-f infrastructure/compose.telemetry.axiom.yaml` after the runtime file.
5. Inspect ingestion in all three datasets. A read token for the operator's diagnostics is a separate credential. Keep it off the collector.

The collector uses a 160 MiB memory limit and 0.35 CPU. The compact profile starts with 100% trace sampling. Use `ENVOYOS_TRACE_SAMPLE` between 0 and 1 and `ENVOYOS_SLOW_QUERY_MS` to tune collection. Check your [Axiom allowance](https://axiom.co/pricing) and actual ingest after a representative day. Sampling traces leaves log and metric volume unchanged.

Axiom owns retention, dashboards and notification rules in this mode. The local Grafana rules and host exporters below apply to the private stack. Configure independent availability checks in either mode.

### Private collection

Run `pnpm dev --telemetry` or `pnpm dev --full` with Valkey. Sign in to [Grafana](http://127.0.0.1:33000) as `admin` using the generated `ENVOYOS_GRAFANA_PASSWORD` from `.env.dev.local`. Change the host port with `ENVOYOS_GRAFANA_PORT`. The initial password applies when Grafana first creates its volume. Rotate an existing password through Grafana.

For production Compose, append `-f infrastructure/compose.telemetry.yaml`. Set independent random values for `ENVOYOS_GRAFANA_PASSWORD` and `ENVOYOS_ALERT_TOKEN`. Restrict access to Compose settings and container inspection. Keep Grafana on loopback. Connect through a private tunnel, for example `ssh -N -L 33000:127.0.0.1:33000 owner@host`. Publish no collector, Prometheus, Loki or Tempo ports.

Open the platform overview. Select an app and time range, compare revisions and check the integration and workflow dashboards. In Explore, select Loki and query `{service_name="envoyos-server"}`. Open a trace from the log's trace ID. Tempo can link back to the matching logs. Check [error reporting](errors.md) separately for defects.

Loki and Tempo retain seven days on local volumes. Prometheus keeps fourteen days with a 2 GB block limit. This limit excludes active writes. Time retention alone cannot enforce a disk ceiling. Measure each volume before and after a normal day. Reserve headroom for PostgreSQL, backups, compaction and the next image. Use a dedicated filesystem with quotas when capacity is tight. Preserve the volumes when replacing containers.

## Add private Linux exporters

Append `-f infrastructure/compose.telemetry.exporters.yaml` only on a trusted Linux host. Node Exporter reads the host filesystem and process information. cAdvisor reads cgroups without access to the Docker socket. Its charts identify cgroups, which can change when containers restart.

Create a dedicated PostgreSQL login through an administrative psql session. Review the metadata exposed by `pg_monitor`. For statement fingerprints, enable `pg_stat_statements` in the existing PostgreSQL preload list during maintenance and install the extension in the `envoyos` database. The exporter limits results to 20 fingerprints and disables query text.

```sql
CREATE ROLE envoyos_monitor LOGIN CONNECTION LIMIT 3;
GRANT pg_monitor TO envoyos_monitor;
GRANT CONNECT ON DATABASE envoyos TO envoyos_monitor;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
\password envoyos_monitor
```

Put the same password in `/run/envoyos/monitor_password` and grant read access to the exporter user. Use `ENVOYOS_MONITOR_PASSWORD_FILE` to change the path. Confirm `pg_up` is 1 and check collector success for statement statistics. WAL archive age appears after the first successful archive. Backup age comes from the recovery service.

For production Valkey, include the cache overlay and append `-f infrastructure/compose.telemetry.cache.yaml`. Supply a private JSON object in `/run/envoyos/redis_exporter` mapping `redis://valkey:6379` to the password. Grant UID 59000 read access. Override the path with `ENVOYOS_REDIS_EXPORTER_FILE`. Confirm `redis_up` is 1.

## Choose error reporting

Set `ENVOYOS_ERROR_PROVIDER` independently of the collector. The server rate limits reports and omits exception messages and request bodies.

- `internal` counts reports and records sanitized error classes in local history when local collection is active. It ignores any Sentry DSN.
- `sentry` requires `ENVOYOS_ERROR_DSN`.
- `axiom` requires `ENVOYOS_AXIOM_DOMAIN`, a separate events dataset in `ENVOYOS_AXIOM_ERRORS` and an ingest-only token in `ENVOYOS_AXIOM_ERROR_TOKEN`. The server checks the [ingest receipt](https://axiom.co/docs/restapi/endpoints/ingestToDataset) for rejected events.

Without a selector, the server uses Sentry when a DSN is set and disables error delivery otherwise.

## Review service objectives

Use these as initial objectives. Compare normal and peak intervals before tightening them. A five-minute alert window can detect a regression before the monthly objective is missed.

| Measure                      | Target                           | Evidence                                      |
| ---------------------------- | -------------------------------- | --------------------------------------------- |
| API and sign-in availability | 99.9% per month                  | External readiness and identity checks        |
| Interactive requests         | P95 below 300 ms                 | HTTP histogram by app, operation and revision |
| Due workflows                | Start within 5 seconds           | Queue age and dispatch traces                 |
| Event delivery               | Within 3 seconds                 | Subscriber age and delivery traces            |
| Object operations            | 99.5% successful per month       | Storage outcomes and provider receipts        |
| Notifications                | P95 dispatch below 30 seconds    | Delivery attempts and timestamps              |
| Telemetry                    | Samples less than 60 seconds old | Heartbeat and last gauge timestamps           |

Use delivery records for monthly counts. Samples of queue age alone cannot establish a percentile. Report missing evidence separately. Keep historical aggregates outside the seven-day trace window if you need monthly comparisons.

## Route alerts

Grafana groups alerts by rule and app. It sends a bearer-authenticated webhook to the internal server. The incident registry deduplicates by fingerprint and start time. Rotate the alert token on both services together. Use the [incident runbooks](incidents/README.md) to confirm recovery.

To add direct Telegram delivery, append `-f infrastructure/compose.telemetry.telegram.yaml` and set `ENVOYOS_TELEGRAM_TOKEN` and `ENVOYOS_TELEGRAM_CHAT` for an approved destination. High and critical alerts send the rule name, state and severity. A Grafana silence governs direct delivery. Silencing a registry entry alone leaves external delivery active.

## Detect a complete outage

Install `infrastructure/telemetry/uptime/compose.yaml` on an independent host. Supply the approved external webhook URL in `/run/envoyos/uptime_url`, readable by Alertmanager. The receiver must accept Alertmanager firing and recovery notifications independently of EnvoyOS. Change the secret path with `ENVOYOS_UPTIME_WEBHOOK_FILE`.

The probe checks the public HTTPS readiness route every 30 seconds. It rejects redirects, checks certificate expiry and sends no credentials. Replace `targets.json` through `ENVOYOS_UPTIME_TARGETS` to test staging. Test with a controlled receiver first. Stop staging, verify delivery, restart it and confirm the recovery notification.

For an independent missed-heartbeat alert, append `-f infrastructure/compose.telemetry.heartbeat.yaml` to the primary stack. Store a single curl configuration line of the form `url = "https://your-heartbeat-endpoint"` in `/run/envoyos/heartbeat.curl`. Restrict the directory and grant UID 100 read access to this file. Set a three-minute deadline at the external service. The sender pings once a minute only after the internal readiness check passes. Keep the heartbeat URL out of logs and command arguments.

## Monitor recovery

Set `ENVOYOS_BACKUP_ENABLED=true` on the scheduler or combined server when the [backup jobs](recovery.md) are installed. The backup-enabled Compose profile does this. The Storage and recovery dashboard shows verified file bytes, archive lag, pending segments, storage headroom and restore evidence. Mirror the archive, checkpoint and drill alerts in your hosted destination. Monitor the jobs independently if the whole VPS goes offline.
