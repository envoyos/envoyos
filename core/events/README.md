# Events

The transactional outbox lets one application announce changes without waiting for every consumer. Each subscriber can process and retry its delivery independently.

## Subscribe to a resource change

1. Publish the resource identifier, revision and event version alongside the resource write.
2. In the subscriber, reload the current resource and check that the change still applies. A newer revision may already exist.
3. Record the event receipt and any local changes in one transaction. Use a stable idempotency key for an external write.

## Where to make changes

Publish a change through [Outbox.ts](src/Outbox.ts) inside the transaction that writes the resource. A rollback then discards both writes.

[Dispatch.ts](src/Dispatch.ts) leases deliveries and checks each acknowledgment. A subscriber can receive the same event again after a crash. Use [Replay.ts](src/Replay.ts) for operator retries and subscriber controls.

## Check the result

Roll back a resource write and confirm that no delivery appears. Then deliver one committed event twice and check for a single side effect. If a provider timed out, reconcile its receipt before replaying the delivery.

See [event delivery](../../docs/execution/events.md) and the [behavior checks](../../apps/server/test/database/Events.test.ts).

## Installed events

The issuer records a publication receipt, allowed fields and an outbox reference in one transaction. A PostgreSQL trigger schedules one run per matching rule and event in that transaction. The scheduler leases steps and rechecks grants before dispatch. See [Automations](../../docs/execution/events.md#automate-an-installed-application) for setup and recovery.
