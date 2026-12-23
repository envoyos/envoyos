# @envoyos/cache

Private. A per-process read cache for the server, with an optional Valkey or Redis second level. Settings, search and reference resolution use it to avoid repeated database work. Server only.

## Modules

- [ReadCache.ts](src/ReadCache.ts): the `ReadCache` service and `ReadCache.layer`. `read(key, schema, load)` returns a cached value or runs `load` once for all concurrent callers of the same key. `stats` reports hits, misses, waits and errors.
- [CacheConfig.ts](src/CacheConfig.ts): `cacheConfig` reads the provider and namespace. `connectValkey` reads the Valkey settings and loads the client. Import the client only through `connectValkey`, so a memory-only process never loads Node Redis.
- [Valkey.ts](src/Valkey.ts): the remote connection. It connects in the background and retries from 1 second up to every 30 seconds. Until it connects, commands fail with `CacheUnavailable`. Each command times out after 150 ms. A failed remote read falls through to `load`, and a failed remote write is skipped.

## Operations

Each operation has its own bounded local cache:

| Operation             | Entries | Lifetime |
| --------------------- | ------- | -------- |
| `settings`            | 512     | 60 s     |
| `search`              | 128     | 15 s     |
| `references`          | 256     | 15 s     |
| `search.query-vector` | 256     | 10 min   |

## Keys

A key is `{ operation, app, audience, revision, args }`. `args` holds strings, numbers, booleans and `null`.

Nothing clears an entry before it expires. Put every dependency of the result in `audience` or `revision`, and change the revision when the effective value changes. Check the caller's access before the read, not inside the cached value.

A remote hit is decoded with the caller's schema. A value that fails to encode with the schema is returned but never stored.

## Configuration

- `CACHE_PROVIDER`: `memory` (default), `valkey` or `redis`.
- `CACHE_ENV`: the key namespace, `development` by default.
- `VALKEY_HOST` (default `127.0.0.1`), `VALKEY_PORT` (default `6379`), and `VALKEY_PASSWORD` or `VALKEY_PASSWORD_FILE`. The file wins when both are set.

Metrics: `platform_cache_requests_total`, `platform_cache_hit_percent` and `platform_cache_remote_connected`.

## Test

```sh
pnpm vitest run apps/server/test/unit/Cache.test.ts
```

`@envoyos/settings`, `@envoyos/search` and the server's reference resolver read through `ReadCache`. The server's rate limiter and live transport reuse `connectValkey` for their own commands and publish and subscribe.
