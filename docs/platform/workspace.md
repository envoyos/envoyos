# Manage settings, cache and search

Send requests with the application's session. Alpha uses `/alpha/search` on the API host. Beta uses `/api/search` through its same-origin proxy. Include the trusted browser origin and `X-CSRF` proof on authenticated POST requests. Use the owner session for `/system`.

## Change a setting

Only the owner can read and change preferences. Read `GET /alpha/settings/timezone` first. The response includes the effective value, its source and the current revision. The first matching override wins, in order of device, application, owner and default.

| Key                      | Default | Allowed overrides          |
| ------------------------ | ------- | -------------------------- |
| `timezone`               | `UTC`   | Device, application, owner |
| `search.enabled`         | `true`  | Application, owner         |
| `search.semantic`        | `false` | Application, owner         |
| `integration.credential` | `null`  | Application                |

For revision zero, POST this body to `/alpha/settings/timezone`.

```json
{ "scope": "application", "revision": 0, "value": "Asia/Kolkata" }
```

To remove that override, POST the scope and latest revision to `/alpha/settings/timezone/reset`. A device override can still take precedence. A host-only browser cookie identifies the device. Clearing it loses access to that device's overrides. Use `/system/settings/timezone` for the owner default.

All scopes for the same owner and key share a revision. On HTTP 409, read again and show the winner before retrying. Writes and resets are audited. Flags never grant access. For credentials, supply the ID of an active integration credential for this owner and app. Reset it to clear the reference. Never send a secret as a setting.

## Choose a cache profile

`pnpm dev` uses local memory. `pnpm dev --valkey` adds a shared cache. Each process holds up to 512 settings for 60 seconds and 128 search entries for 15 seconds. Reads still check current revisions and permissions. Sessions, authorization decisions and credential settings stay outside this cache.

Inspect `GET /system/cache` on each process. Compare loads, hits, waits, evictions and errors. Remote hits count reads served by Valkey after a local miss. A remote error or an invalid entry falls back to the source. Each remote operation has a 150 ms deadline.

For a standalone server, set `CACHE_PROVIDER` to `memory`, `redis` or `valkey`. Give each installation a distinct `CACHE_ENV`. For Valkey, set `VALKEY_HOST`, `VALKEY_PORT` and either `VALKEY_PASSWORD_FILE` or `VALKEY_PASSWORD`. The file takes precedence.

On the host, encrypt a random password using the existing SOPS binary workflow as `/etc/envoyos/valkey.sops.json`. Use only letters, digits, underscores and hyphens. The host start script writes `/run/envoyos/valkey_password`. Include [the cache overlay](../../infrastructure/portable/valkey.yaml) after the base and runtime files. Valkey uses an internal network, a 64 MiB eviction threshold and a 128 MiB container limit. For a signed installation, select Valkey with `--valkey` at initialization. Its contents are disposable.

PostgreSQL counts sensitive attempts across processes. Login, pairing, polling, invitations, redemption and publication each have an installation-wide budget of 30 attempts per 60-second window. Local limits also apply. Respect `Retry-After` on HTTP 429. A database failure blocks these operations even if Valkey is healthy.

## Find records

POST `{"query":"invoice","limit":20,"offset":0}` to `/alpha/search` for one app or `/system/search` for all enabled apps. Queries accept 1–256 characters, limits 1–50 and offsets 0–200. The count covers only the returned page. Each item includes app, kind, ID, title, snippet and link.

Owners can find indexed fixture records, published reports and file names. Guests see only authorized demo records. Providers recheck current access and content before returning results, including cached matches. Revoked or deleted records disappear from subsequent searches even if the index still contains them.

On the share host, POST to `/search` for public file names. Listing requires a separate `indexPublic: true` on a confirmed public file grant with preview access and no redemption limit. Public grants default to unlisted in search. Invitations, private links and file contents never enter this directory.

## Build and inspect the index

The [event dispatcher](../execution/events.md) indexes committed changes automatically. The [scheduler](../execution/scheduling.md) runs a repair at 03:00 UTC by default. Rebuild manually to repair a gap. If a provider changed during a rebuild, restart with `--restart`. Use the same runtime database, fixture and disabled-app settings as the server. In Docker, run `docker exec "$project-server-1" node apps/server/bundle/Search.js status` with the Compose project name in `project`. Substitute the commands below after `Search.js` or run them from the repository with the server environment.

```sh
pnpm run search rebuild
pnpm run search status
pnpm run search models
pnpm run search model add --privacy confidential
pnpm run search model activate --key ollama/nomic-embed-text/768
```

Repeat a running rebuild to resume it. One projection rebuild runs at a time. Use `--restart` to discard the checkpoint if the provider registry changed. Records with an invalid ID, owner or revision are skipped and counted as failed records, with a warning that names the app, kind and ID. Titles and text over their limits are cut, and NUL characters are removed. `status` reports failed records, document count, index age and rebuild progress.

### Embedding models

Semantic search uses the model bound to the `system/search-embedding` role in Core AI. A fresh install has no search model and searches lexically. `model add` probes the role with one input and registers its model as `building`, keyed `<provider>/<model>/<dimension>`. The size must be 384, 768, 1024 or 1536. Only one model builds at a time. The privacy class defaults to `confidential`, so indexed content may leave the machine unless the role resolves to a local model; choose `private` to keep it on Ollama.

Adding a model queues every semantic document for it. The `Search.embed` scheduler task embeds the queue in batches of `SEARCH_EMBED_BATCH` (default 32, 1 to 128), with no transaction open during the call. A vector is stored only while its document still has the digest that was embedded, so an edit during the call is embedded again. Live writes queue a vector for the building and active models. Budget, rate-limit and availability failures retry later with backoff, from 30 seconds up to 1 hour, without counting an attempt. Malformed or invalid answers count an attempt, and a document stays queued as a visible failure after 5. `models` lists each model with its document count, coverage, pending and failed documents.

Activation needs a building model whose queue holds nothing below 5 attempts. It retires the previous model and empties every cached search. The `Search.retire` task deletes a retired model's vectors 24 hours after the activation, 5,000 rows per pass, then the model. To switch back within that time, bind the role to the old model again and add it: only documents without a current vector of that model are embedded. Changing the role's model or size never changes stored vectors; add and activate the new model.

The corresponding owner routes are `GET /system/search/status`, `POST /system/search/rebuild` (`batch` 1–100, `steps` 1–20, `restart`), `GET /system/search/models`, `POST /system/search/models` with `{"privacy":"confidential"}` and a fresh sign-in, and `POST /system/search/models/activate` with `{"key":"<model key>"}`. The key goes in the body because it contains `/`, which Ingress refuses in an encoded path.

Index writes lock one document and its app's cache generation, never the whole index. A write in one app keeps every other app's cached searches. PostgreSQL uses full-text and trigram matching. With an active search model, a search also embeds the query through the `system/search-embedding` role and caches the vector for 10 minutes. A nearest-neighbor branch then reads the model's HNSW index, and reciprocal rank fusion merges it with the lexical branch. If embedding fails, the search stays lexical and the response carries `semantic: "unavailable"`. A configured external engine replaces the lexical branch for the providers it indexes. Each pass ranks in one statement and checks its candidates with one batch per provider.
