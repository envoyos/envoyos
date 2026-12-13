# Notifications

An application can put an alert in the owner inbox even when no delivery provider is configured. Optional channels can deliver alerts immediately or collect them for a digest.

## Send an alert

1. Record the alert alongside the change that caused it, such as a workflow entering approval.
2. Open Notifications in Console and connect a delivery channel. Verify its destination and choose the delivery window.
3. Run the scheduler and trigger the change. Open the inbox entry to inspect its delivery state.

## Where to make changes

[Inbox.ts](src/Inbox.ts) records an owner alert and pending deliveries in the caller's transaction. [Preferences.ts](src/Preferences.ts) resolves channel overrides and delivery windows.

[Dispatcher.ts](src/Dispatcher.ts) claims batches and reconciles receipts. Check delivery evidence before retrying a send whose outcome is unknown. [Transport.ts](src/Transport.ts) maps provider responses to delivery outcomes.

## Check the result

If the entry appears in the inbox but no message arrives, check the destination, quiet hours and digest schedule. A suppressed delivery and a provider rejection need different fixes.

See [notification delivery](../../docs/execution/notifications.md) and the [behavior checks](../../apps/server/test/database/Notifications.test.ts).
