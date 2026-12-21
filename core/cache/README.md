# Read cache

The server reuses recent settings and search results to reduce database work. Each process keeps up to 512 settings entries for one minute and 128 search entries for 15 seconds.

## Cache a settings read

Pass a key, the result schema and the load effect to the cache. For example, a timezone lookup could use this key when `audience` identifies the owner and device and `revision` covers the applicable settings.

```ts
const key = { operation: "settings", app: "alpha", audience, revision, args: ["timezone"] } as const
```

`args` is a list of strings, numbers, booleans and `null`. Resolve the caller's access first.

Nothing clears an entry before it expires. Put every dependency of the result in `audience` or `revision`, and change the revision when the effective value changes. A write then misses in every process.

## Where to make changes

[ReadCache.ts](src/ReadCache.ts) caches settings and search reads. Concurrent requests for one key share the load. The key includes the application, audience, revision, and request arguments. Each process keeps the decoded value. Valkey keeps the JSON encoding, and a remote hit is checked against the caller's schema.

When a read depends on a permission or preference, include that dependency in its audience or revision. [Valkey.ts](src/Valkey.ts) owns the optional remote connection. It retries a failed connection in the background, from 1 second up to every 30 seconds. Until it connects, commands fail with `CacheUnavailable` and reads fall back to the database. The `platform_cache_remote_connected` gauge reads 1 once the connection is open. [CacheConfig.ts](src/CacheConfig.ts) reads the provider and loads `Valkey.ts` through `connectValkey` only when a remote provider is configured. Import the client from there, never `Valkey.ts` directly, so a memory-only process never loads Node Redis.

## Check the result

Repeat a read before it expires. The second request should hit the cache. Run two concurrent reads for a fresh key and check that only one load runs. Change the revision and verify that the loader runs again.

See [cache configuration](../../docs/platform/infrastructure.md) and the [behavior checks](../../apps/server/test/unit/Cache.test.ts).
