# Settings, cache and search

Use the API host with the application session. For example, Alpha calls `/alpha/search` directly. An app with a configured reverse proxy can call `/api/search` on its own host. Send the trusted browser origin and `X-EnvoyOS-CSRF` proof on authenticated POST requests. Use a system owner session for `/system` operations.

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

For a standalone server, set `ENVOYOS_CACHE_PROVIDER` to `memory`, `redis` or `valkey`. Give each installation a distinct `ENVOYOS_CACHE_ENV`. For Valkey, set `ENVOYOS_VALKEY_HOST`, `ENVOYOS_VALKEY_PORT` and either `ENVOYOS_VALKEY_PASSWORD_FILE` or `ENVOYOS_VALKEY_PASSWORD`. The file takes precedence.

On the host, encrypt a random password using the existing SOPS binary workflow as `/etc/envoyos/valkey.sops.json`. Use only letters, digits, underscores and hyphens. The host start script writes `/run/envoyos/valkey_password`. Include [the cache overlay](../infrastructure/compose.cache.yaml) after the base and runtime files. Valkey uses an internal network, a 64 MiB eviction threshold and a 128 MiB container limit. Both [Dokploy profiles](operations/dokploy.md) already include this overlay and double those two limits. Its contents are disposable.

PostgreSQL counts sensitive attempts across processes. Login, pairing, polling, invitations, redemption and publication each have an installation-wide budget of 30 attempts per 60-second window. Local limits also apply. Respect `Retry-After` on HTTP 429. A database failure blocks these operations even if Valkey is healthy.

## Find records

POST `{"query":"invoice","limit":20,"offset":0}` to `/alpha/search` for one app or `/system/search` for all enabled apps. Queries accept 1–256 characters, limits 1–50 and offsets 0–200. The count covers only the returned page. Each item includes app, kind, ID, title, snippet and link.

Owners can find indexed fixture records, published reports and file names. Guests see only authorized demo records. Providers recheck current access and content before returning results, including cached matches. Revoked or deleted records disappear from subsequent searches even if the index still contains them.

On the share host, POST to `/search` for public file names. Listing requires a separate `indexPublic: true` on a confirmed public file grant with preview access and no redemption limit. Public grants default to unlisted in search. Invitations, private links and file contents never enter this directory.

## Build and inspect the index

The [event dispatcher](events.md) indexes committed changes automatically. The [scheduler](scheduling.md) runs a repair at 03:00 UTC by default. Rebuild manually to repair a gap. If a provider changed during a rebuild, restart with `--restart`. Use the same runtime database, fixture and disabled-app settings as the server. In Docker, run `docker exec "$project-server-1" node apps/server/dist/Search.js status` with the Compose project name in `project`. Substitute the commands below after `Search.js` or run them from the repository with the server environment.

```sh
pnpm search rebuild --model fixture-v1
pnpm search status
pnpm search rebuild --model fixture-v2 --batch 1 --steps 1
pnpm search rebuild --model fixture-v2
pnpm search activate --model fixture-v2
```

Repeat a running rebuild with the same model to resume. Use `--restart` to discard its checkpoint if the provider registry changed. Check failed records, index age, active model and coverage. Activation requires a completed rebuild with coverage for every live indexed document. To switch back, rebuild the previous model and activate it.

The corresponding owner routes are `GET /system/search/status`, `POST /system/search/rebuild` and `POST /system/search/activate`. Send `{"model":"fixture-v2"}` to both POST routes. Rebuild also accepts `batch` (1–100), `steps` (1–20) and `restart`.

PostgreSQL uses full-text and trigram matching. Optional semantic ranking combines lexical results with exact vector matches. The two fixture models use fixed word groups, such as invoice and bill. They exercise model upgrades and ranking without sending data to an AI provider. They do not support general semantic search.
