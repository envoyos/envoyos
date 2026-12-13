# Deploy your personal OS with one Dokploy Compose project

Use a Git-backed **Docker Compose** project. Select `infrastructure/compose.dokploy.yaml` and keep its project name stable. The checkout supplies the server and web builds, provisioning scripts and Caddy configuration. Use a recent Docker Compose with environment secrets, `extends` and `!reset`. The server and static builds need more memory than normal operation.

## Configure once

1. Set `DOMAIN` to your permanent hostname, such as `example.com`. Point it and its `api`, `console`, `mcp`, `share`, `storage` and `tide` subdomains at Dokploy. Traefik labels use `dokploy-network`, `websecure` and the `letsencrypt` resolver. Change `CERT_RESOLVER` if needed. Avoid duplicating these routes in Domains.
2. Follow [the setup guide](../../SETUP.md) to generate secrets. Paste the private `.env.production.local` contents into the Compose project's **Environment** tab. Keep the file out of Git. Anyone with project environment or Docker access can read secrets. Never paste rendered Compose output into logs.
3. Stop development polling before moving a bot to production. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and a random `TELEGRAM_WEBHOOK_SECRET`. For concurrent development use another bot. Check `TIDE_EXTENSION_ORIGIN` against the installed extension ID.
4. Validate privately with `docker compose --env-file .env.production.local -f infrastructure/compose.dokploy.yaml config --quiet`. Deploy with builds enabled. Provisioning runs before migrations. Caddy starts after the server is healthy. Only Caddy joins the proxy network.
5. Check `https://api.example.com/health/live` and [enroll the owner](../identity.md) from the server terminal. Add model credentials through Console, then pair Telegram and the extension.

## Preserve the installation

For a fresh installation generate independent hex values with `openssl rand -hex 24` for `PG_PASSWORD`, `RUNTIME_PASSWORD`, `MIGRATOR_PASSWORD`, `ENGINE_PASSWORD`, `VALKEY_PASSWORD`, `S3_SECRET` and `TIDE_AUDIT_IP_SALT`. Use `openssl rand -hex 32` for the webhook secret and a separate vault key. Set `VAULT` to one line of JSON shaped like `{"current":"v1","keys":{"v1":"<64 hex digits>"}}`. Set `TIDE_AI_ENABLED=true` for Tide AI.

Keep the credentials and key ring stable across redeploys. Back up both the PostgreSQL and SeaweedFS volumes and the environment securely. This project uses local object storage and container logs. It does not schedule off-site backups. The separate [Axiom](monitoring.md) and [backup](recovery.md) configurations require host provisioning and external services.
