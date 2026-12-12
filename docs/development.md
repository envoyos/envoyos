# Local services

Run Docker with Compose 2.23.1 or newer. Run commands from the repository root. Use a local Docker engine so the published ports belong to this machine.

| Command             | Result                                                                        |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`          | Start PostgreSQL and SeaweedFS. Wait for healthy services.                    |
| `pnpm dev --valkey` | Start the same stack with the optional Valkey service.                        |
| `pnpm dev:stop`     | Remove this checkout's containers and network. Keep its database and objects. |

The first start generates credentials and stable loopback ports in `.env.dev.local`. Keep this file private and retain it with the volumes. PostgreSQL reads its initial password only when creating the database. Changing a password in this file does not rotate it in an existing volume.

The CLI prints the Compose project and ports. It derives the project name from the checkout's absolute path. Separate worktrees get separate networks and volumes. Moving a checkout changes the project name. Stop the old project before moving it and keep its original project name for recovery.

## Connect locally

Use the generated values in place of the redactions below. Each service listens on `127.0.0.1`. These credentials are for disposable local use only.

```dotenv
ENVOYOS_PG_PORT=<postgres-port>
ENVOYOS_S3_PORT=<s3-port>
ENVOYOS_VALKEY_PORT=<valkey-port>
ENVOYOS_PG_PASSWORD=<redacted>
ENVOYOS_S3_SECRET=<redacted>
ENVOYOS_VALKEY_PASSWORD=<redacted>
```

- PostgreSQL 19 has user `envoyos`, database `envoyos` with the vector extension, and a separate `envoyos_engine` database. This local bootstrap user has administrative privileges.
- Use path-style S3 requests over HTTP with access key `envoyos`, region `us-east-1` and bucket `envoyos`.
- Valkey uses the default user and the generated password. Treat cached entries as disposable.

## Resolve a port conflict

Read the conflicting address in the Docker error. Run `pnpm dev:stop` in the affected checkout. Change only the conflicting port in `.env.dev.local` to a free high port. Start again. Leave the other process running.

To switch off an already running Valkey container, stop the checkout and start it without the flag. The CLI never deletes named volumes.

## Reset disposable data

This permanently removes the selected development project's database and objects. Record the exact project ID printed by the CLI. Run `pnpm dev:stop`. Verify the project label and volume names before removing anything. Replace the placeholder with your recorded ID.

```sh
project='envoyos-<checkout-id>'
docker volume ls --filter "label=com.docker.compose.project=$project"
docker volume rm "${project}_postgres" "${project}_seaweedfs"
```

Start again with `pnpm dev` to initialize fresh volumes with the same local credentials.
