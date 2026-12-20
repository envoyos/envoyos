# Choose infrastructure providers

Use the environment for deployment choices. Manage [AI connections, profiles and budgets](../intelligence/ai.md) in Console.

| Installation   | Where to edit                                          | How to activate                                                                       |
| -------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Signed release | `env/infrastructure.env` in the installation directory | Run `envoyos config plan`, then `envoyos config apply`                                |
| Manual Compose | Private `/run/envoyos/providers.env` on the host       | Recreate the affected services with the same project and overlays                     |
| Development    | `.env.dev.local` at the checkout root                  | Check [forwarded variables](../../infrastructure/providers.yaml), then run `pnpm dev` |

Check **Settings > Infrastructure** in Console. **Connected** means a read check succeeded. **Configured** checks required settings without sending mail, SMS or files. Test a real operation with a destination you control before relying on delivery.

## Email and SMS

Leave email settings empty to disable delivery, or set `EMAIL_PROVIDER=off` to disable it while retaining credentials. Without an explicit provider, setting `EMAIL_FROM` or `RESEND_API_KEY` selects Resend. Set `EMAIL_FROM` to a verified sender for every enabled email provider. Use [notification settings](../execution/notifications.md#pair-destinations) to verify the recipient.

| Setting                   | Required credentials                                                  |
| ------------------------- | --------------------------------------------------------------------- |
| `EMAIL_PROVIDER=resend`   | `RESEND_API_KEY`                                                      |
| `EMAIL_PROVIDER=postmark` | `POSTMARK_TOKEN`                                                      |
| `EMAIL_PROVIDER=smtp`     | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`                             |
| `EMAIL_PROVIDER=ses`      | `SES_REGION`, `SMTP_USER`, `SMTP_PASSWORD` using SES SMTP credentials |
| `SMS_PROVIDER=twilio`     | `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM`                           |
| `SMS_PROVIDER=sns`        | `SNS_REGION` and AWS credentials                                      |

Both SMTP transports require TLS. `SMTP_PORT` defaults to 587. Use international phone numbers beginning with `+`.

## Cache, realtime and rate limits

- `CACHE_PROVIDER` defaults to `memory`. For `redis` or `valkey`, set `VALKEY_HOST`, `VALKEY_PORT` and either `VALKEY_PASSWORD` or `VALKEY_PASSWORD_FILE`. Give each installation its own `CACHE_ENV`. See [cache profiles](workspace.md#choose-a-cache-profile).
- `REALTIME_PROVIDER` defaults to `in-process` for memory and `valkey` for network caches. For `nats`, supply `NATS_URL`.
- `RATE_LIMIT_PROVIDER` accepts `memory` (default), `postgres` and `valkey`. Sensitive operations keep a separate PostgreSQL limit.

## Encryption keys

Keep the same key ring when changing sources. Verify that an existing [connected account](../connections/integrations.md) still works before retiring the original source.

| Setting                               | Key source                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `SECRETS_PROVIDER=database` (default) | Key ring in `VAULT_FILE`                                                                 |
| `SECRETS_PROVIDER=vault`              | KV v2 HTTPS endpoint `VAULT_KV_URL`, `VAULT_TOKEN` and a JSON string named `ring`        |
| `SECRETS_PROVIDER=kms`                | Base64 AWS ciphertext in `KMS_RING`, plus `KMS_REGION`, `KMS_KEY_ID` and AWS credentials |

## Embeddings and search

Semantic search embeds through the AI gateway with the profile assigned to Search embeddings (`system/search-embedding`). A fresh install has no search model and searches lexically. See [embedding models](workspace.md#embedding-models).

`EMBEDDINGS_PROVIDER=gateway` uses the assigned embedding profile by default. Select `ollama` to allow only Ollama profiles. Use `fixtures` only for tests with `FIXTURES` and `AI_FIXTURE_ORIGIN`. `SEARCH_EMBED_BATCH` sets the documents in one embedding call: 32 by default, 1 to 128.

`SEARCH_PROVIDER=postgres` keeps search in PostgreSQL. Selecting `meilisearch` or `typesense` copies titles and document bodies to the external service. Set `SEARCH_URL`, `SEARCH_INDEX` and `SEARCH_KEY`. Use a private index and make `scope` filterable.

- Typesense needs string fields `scope`, `title`, `body`, `record` and `digest`, plus an `int64` field named `revision`.
- Give the Meilisearch key permission to add and delete documents and to read tasks.

The scheduler publishes up to 50 changes every two seconds and retries failed batches. The scheduler deletes removed documents from the external index by ID. When an app loses its search grants, it deletes that app's delivered documents too. Purge waits for the configured external index to acknowledge these deletions. If the CLI reports pending deletions, check index availability and retry. After recreating the index, run `pnpm run search sync` with operator credentials. PostgreSQL and current permissions still validate results. See [index maintenance](workspace.md#build-and-inspect-the-index).

## Files, backups and telemetry

[Choose object storage](storage.md#choose-a-provider) before enabling [file processing](processing.md). Restrict [recovery credentials](../operations/recovery.md) to backup jobs. Configure [metrics and traces](../operations/monitoring.md) separately from [error reports](../operations/errors.md).
