# @envoyos/events

Private. The transactional outbox and its delivery machinery: publishing, leased delivery with receipts, replay, operator history and retention. It also owns the event automation tables. Server only. Its tables live in the `events` schema ([Schema.ts](src/Schema.ts)).

## How an event moves

1. A writer calls `publish(tx, change)` in the transaction that writes the resource. A rollback discards both. Database triggers publish lifecycle events through the same `events.publish` function.
2. The database routes the event to its subscribers from the `events.routes` table, or to the subscribers the caller names. The platform subscribers are `live`, `search`, `search.rebuild`, `webhooks`, `inbox` and `apps`.
3. The scheduler calls `deliver(subscriber, consumer)`. It leases deliveries up to the subscriber's capacity and fences each claim by generation, so a stale completion is rejected.
4. The consumer returns `completed`, `retry`, `deferred`, `unknown` (the provider may have committed a write) or `quarantined`.

Delivery order is not guaranteed, and a subscriber can see the same event again after a crash. A consumer should reload the resource, check that the change still applies, and record its receipt and local change together with `record`. Remote writes reuse the idempotency key the dispatcher passes.

Installed apps publish events their manifest declares. Those events reach only the `apps` subscriber, and platform events never reach `apps` ([Events.ts](src/Events.ts) `supports`).

## Modules

- [Outbox.ts](src/Outbox.ts): `publish`.
- [Dispatch.ts](src/Dispatch.ts): `reserve`, `acknowledge`, `record` and `deliver`.
- [Replay.ts](src/Replay.ts): `recover` for audited operator retries and `configure` for subscriber controls. A search rebuild never reissues live or remote effects.
- [History.ts](src/History.ts) and [Cursor.ts](src/Cursor.ts): operator views with bounded pages. A cursor names a position, so it still pages after retention deletes an event.
- [Events.ts](src/Events.ts) and [Lifecycle.ts](src/Lifecycle.ts): the versioned lifecycle catalogue and subscription checks. A database test keeps `lifecycle` equal to `events.routes`.
- [Retention.ts](src/Retention.ts): `pruneEvents` and `pruneAutomations`. An event stays while a delivery is pending, retrying or `unknown`, or an automation run points at it.
- [Purge.ts](src/Purge.ts) and [Applications.ts](src/Applications.ts): app purge, and recording changes to the enabled app set.

The HTTP routes, the consumers and the automation scheduler live in [apps/server/src/modules/events](../../apps/server/src/modules/events).

## Test

These need Docker:

```sh
pnpm test:database apps/server/test/database/Events.test.ts apps/server/test/database/Outbox.test.ts apps/server/test/database/AppEvents.test.ts apps/server/test/database/Automations.test.ts
```

`@envoyos/workflows`, `@envoyos/agents`, `@envoyos/integrations`, `@envoyos/notifications`, `@envoyos/settings`, `@envoyos/ai` and the server depend on it.
