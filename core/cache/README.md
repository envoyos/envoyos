# Read cache

The server reuses recent settings and search results to reduce database work. Each process keeps up to 512 settings entries for one minute and 128 search entries for 15 seconds.

## Cache a settings read

Pass a key, the result schema and the load effect to the cache. For example, a timezone lookup could use this key when `audience` identifies the owner and device and `revision` covers the applicable settings.

```ts
const key = { operation: "settings", app: "alpha", audience, revision, args: ["timezone"] } as const
```

Resolve the caller's access first. Change the revision when the effective settings change so another process cannot reuse an old value.

## Where to make changes

[ReadCache.ts](src/ReadCache.ts) caches settings and search reads. Concurrent requests for one key share the load. The key includes the application, audience, revision, and request arguments.

When a read depends on a permission or preference, include that dependency in its audience or revision. [Valkey.ts](src/Valkey.ts) owns the optional remote connection.

## Check the result

Repeat a read before it expires. The second request should hit the cache. Run two concurrent reads for a fresh key and check that only one load runs. Change the revision and verify that the loader runs again.

See [cache configuration](../../docs/platform/infrastructure.md) and the [behavior checks](../../apps/server/test/unit/Cache.test.ts).
