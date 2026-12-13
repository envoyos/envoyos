# Deploy your personal OS with one Dokploy Compose project

Use a Git-backed **Docker Compose** project. Select `infrastructure/compose.dokploy.yaml` and keep its project name stable. The checkout supplies the server and web builds, provisioning scripts and Caddy configuration. Use a recent Docker Compose with environment secrets, `extends` and `!reset`. The server and static builds need more memory than normal operation.

## Configure once

1. Set `DOMAIN` to your permanent hostname, such as `example.com`. Point it and its `api`, `console`, `mcp`, `share`, `storage` and `tide` subdomains at Dokploy. Traefik labels use `dokploy-network`, `websecure` and the `letsencrypt` resolver. Change `CERT_RESOLVER` if needed. Avoid duplicating these routes in Domains.
2. Use [Generate secrets](#generate-secrets) for a new project. Paste the private `.env.production.local` contents into the Compose project's **Environment** tab. Keep the file out of Git. Anyone with project environment or Docker access can read secrets. Never paste rendered Compose output into logs.
3. Stop development polling before moving a bot to production. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and a random `TELEGRAM_WEBHOOK_SECRET`. For concurrent development use another bot. Check `TIDE_EXTENSION_ORIGIN` against the installed extension ID.
4. Validate privately with `docker compose --env-file .env.production.local -f infrastructure/compose.dokploy.yaml config --quiet`. Deploy with builds enabled. Provisioning runs before migrations. Caddy starts after the server is healthy. Only Caddy joins the proxy network.
5. Check `https://api.example.com/health/live` and [enroll the owner](../identity.md) from the server terminal. Add model credentials through Console, then pair Telegram and the extension.

## Generate secrets

In a private Bash shell at the checkout root, set `DOMAIN` to the lowercase hostname without a scheme, path, or port. Run this block once. It refuses to overwrite an existing file.

```bash
(
  set -euo pipefail
  set +x
  set -C
  umask 077
  : "${DOMAIN:?Set DOMAIN first}"
  label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
  if [[ ! $DOMAIN =~ ^$label(\.$label)+$ || ${#DOMAIN} -gt 245 ]]; then
    echo "Use a lowercase domain such as cloud.example.com." >&2
    exit 1
  fi
  if [[ -e .env.production.local || -L .env.production.local ]]; then
    echo "Existing configuration. Stop and check the installation." >&2
    exit 1
  fi
  {
    printf 'DOMAIN=%s\n' "$DOMAIN"
    for key in PG_PASSWORD RUNTIME_PASSWORD MIGRATOR_PASSWORD ENGINE_PASSWORD VALKEY_PASSWORD S3_SECRET TIDE_AUDIT_IP_SALT; do
      value=$(openssl rand -hex 24)
      printf '%s=%s\n' "$key" "$value"
    done
    vault=$(openssl rand -hex 32)
    printf 'VAULT={"current":"v1","keys":{"v1":"%s"}}\n' "$vault"
  } > .env.production.local
  docker compose --env-file .env.production.local -f infrastructure/compose.dokploy.yaml config --quiet
)
```

Use a separate webhook secret for Telegram. Assign Tide model roles and budgets in [Console](../ai.md).

## Preserve the installation

Keep the credentials and key ring stable across redeploys. Back up both the PostgreSQL and SeaweedFS volumes and the environment securely. This project uses local object storage and container logs. It does not schedule off-site backups. The separate [Axiom](monitoring.md) and [backup](recovery.md) configurations require host provisioning and external services.
