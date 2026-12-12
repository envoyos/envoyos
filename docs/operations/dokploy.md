# Run EnvoyOS on an existing Dokploy host

The compact profile targets a shared 4 vCPU, 8 GB machine with about 4 GB free. Dokploy keeps its own PostgreSQL instance, proxy and ports. EnvoyOS uses a separate private PostgreSQL volume. Check free memory and disk during migrations and a normal workload before adding services.

## Prepare one Compose project

1. Keep the existing host and Traefik configuration. Use a Git-backed Docker Compose project with a stable project name. The checkout must include the referenced Compose files, Caddy configuration and provisioning scripts. Verify that the installed Compose supports `include` and `!reset`.
2. Choose `infrastructure/compose.dokploy.yaml` for local logs or `infrastructure/compose.dokploy.axiom.yaml` for off-host history. Use the [Axiom setup](monitoring.md#axiom) before starting that profile. Switch files in the same project to retain its database.
3. Set `ENVOYOS_IMAGE` to the verified image digest. Build it outside the small VPS with the matching `ENVOYOS_REVISION`. Keep the previous digest and a tested backup before upgrades.
4. Follow the secret generation and materialization steps in [host preparation](host.md). Preserve existing credentials and vault keys. The Compose host needs `postgres_password`, `runtime_password`, `engine_password`, `migrator_password` `vault` and [`valkey_password`](../workspace.md#choose-a-cache-profile) under `/run/envoyos`. Restore these private files before containers restart after a reboot. The optional server file `/run/envoyos/telemetry.env` can hold the separate diagnostics read token.
5. Verify that Traefik uses `dokploy-network`, the `websecure` entrypoint and the configured certificate resolver. Set `ENVOYOS_CERT_RESOLVER` if it differs from `letsencrypt`. Point the api, auth, share and mcp subdomains of envoyos.xyz at the proxy. The included [Traefik labels](https://docs.dokploy.com/docs/core/docker-compose/domains) already route these hosts to Caddy on port 8080. Adding the same routes through the Domains tab would duplicate them.

## Check an installation

Run `docker compose -f infrastructure/compose.dokploy.yaml config --quiet` with the selected file and project environment. Check that the rendered stack publishes no host ports. Only Caddy joins the proxy network. The database must pass readiness before provisioning. A failed migration blocks server startup. Inspect both one-shot service logs before retrying.

After deployment, verify `https://api.envoyos.xyz/health/ready`, the certificate on each host and a signed-in request. Follow its [trace](tracing.md) when exporting. Check the external uptime monitor from a different machine.

PostgreSQL has a 1.5 GiB cap, the server 1 GiB, Valkey 256 MiB and Caddy 96 MiB. Valkey starts evicting at 128 MiB. The optional collector adds 160 MiB, bringing the combined long-running container limits to 3 GiB. The server starts with six database connections. Leave space for Dokploy, the OS, one-shot jobs and image updates. Inspect memory pressure, restart counts, pool waits and telemetry drops before tuning. The full local Grafana stack belongs on a larger host.

## Enable backups

The compact and Axiom profiles alone do not schedule backups. After preparing private object storage, the off-site archive and recovery keys, follow the [recovery runbook](recovery.md). The backup-enabled profile includes Axiom, the storage overlay, an archive-enabled PostgreSQL image and an on-demand backup operator. Preserve the project name and data volume. Allow for a PostgreSQL restart, 384 MiB of operator memory and additional WAL disk usage. Run full restore drills on another machine.
