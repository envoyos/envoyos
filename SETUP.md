# Set up a personal OS on a VPS

Give your agent this file and the repository. This guide assumes a fresh installation on a VPS running Dokploy. The owner creates the passkey privately.

## Confirm the target

1. Get the owner's domain, VPS, Dokploy project, and approved Git revision. Use the permanent domain for enrollment. Passkeys depend on it.
2. Check that Docker Compose and Dokploy are running. Verify the `dokploy-network` network and the Traefik settings in [the deployment guide](docs/operations/dokploy.md).
3. Check for existing deployments and volumes. If any belong to this installation, stop and locate their original configuration. Never replace keys or delete volumes during setup.
4. Point the domain and its `api`, `console`, `mcp`, `share`, `storage`, and `tide` subdomains at the VPS. Home serves sign-in at `/auth`.

## Create the installation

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

1. Create a Git-backed **Docker Compose** project for the approved revision. Select `infrastructure/compose.dokploy.yaml`. Keep its project name stable.
2. Transfer the file contents privately to **Environment**. Store an encrypted copy off the VPS. Never print the file or rendered Compose configuration in chat or logs.
3. Deploy with builds enabled. Check that `provision` and `migrate` exit successfully and `server` becomes healthy. Run `curl -fsS "https://api.$DOMAIN/health/live"`. Visit `/auth` on the main domain over trusted HTTPS.

## Hand enrollment to the owner

1. Have the owner open the **server** container terminal privately and run `node apps/server/dist/Bootstrap.js`. The secret expires in 15 minutes. Keep it out of chat.
2. On `/auth`, open **More options** and select **Set up or recover access**. Enter the secret, optionally add a public display name and photo, and select **Enroll owner**. Create the passkey on the owner's device.
3. Save the recovery codes offline. Add a second authenticator under **Manage owner access**. Test sign-in in a private window.

## Verify and hand off

1. Open Home, Console, and Tide. Check the owner identity and favicon. Review **Settings → Infrastructure** in Console. A configuration check alone does not prove a service works.
2. Report the URLs, revision, health results, and any failed checks. Leave optional [providers](docs/infrastructure.md) disabled until the owner chooses them.
3. Before storing important files, arrange [off-site recovery](docs/operations/recovery.md) and test a restore. The default project keeps PostgreSQL and object storage on the same VPS.
