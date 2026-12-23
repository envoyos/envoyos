# @envoyos/settings

Typed owner settings with device, application and owner overrides, optimistic revisions, feature flags and cached reads. The narrowest override wins: device, then application, then owner, then the definition's fallback.

## Modules

- [Definitions.ts](src/Definitions.ts): the registry of versioned definitions with their scopes, schema and fallback. Core defines `timezone` (fallback `UTC`), the `search.enabled` and `search.semantic` flags, `integration.credential` and the owner's `retention` policy. Browser preferences live under `ui.<app>`, and Console and Home store theirs as `ui.console` and `ui.home` under `system`. When a definition's `version` goes up, `migrate` upgrades older stored values. A value no migration covers reads as absent.
- [Settings.ts](src/Settings.ts): `read(app, device, key)` checks access and reads the head revision in the caller's transaction. It returns a lookup to run after that transaction commits, which may hit the [read cache](../cache/README.md). `readUncached` resolves inside the transaction. `ownerValue` reads with no actor, for background work such as retention. Failures are `SettingsError` with reason `Invalid`, `Conflict` or `Corrupt`.
- [Writes.ts](src/Writes.ts): `write` and `reset` succeed only if the caller's revision is current. Otherwise they fail with `Conflict`.
- [Flags.ts](src/Flags.ts): `flags`, `flag` and `publicSearchEnabled` evaluate the search flags for an owner, a demo guest or a caller without an actor. A positive flag grants no resource access.
- [Schema.ts](src/Schema.ts): `core.setting_revisions` and `core.setting_overrides`. Each owner has one revision per key across all apps and devices, and a reset keeps it, so an old tab cannot reuse revision zero.
- [Purge.ts](src/Purge.ts): removes a purged app's overrides.

The HTTP routes are `GET /<app>/settings/:key`, `POST /<app>/settings/:key` and `POST /<app>/settings/:key/reset`, defined in [@envoyos/api](../../packages/api/src/Settings.ts) and served by the [workspace module](../../apps/server/src/modules/workspace/http.ts).

## Tests

```sh
pnpm vitest run core/settings
pnpm test:database apps/server/test/database/Settings.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker.

## Used by

`apps/server` (workspace routes, retention, bootstrap and AI tools) and [@envoyos/workflows](../workflows/README.md), whose authorization reads integration credentials.
