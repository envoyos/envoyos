# Connected accounts

An owner can connect a service once and grant different applications access to different operations. The platform keeps credentials on the server and tracks what each app did.

## Grant a scoped read

1. Connect a provider account in Console and verify that discovery lists the intended resource, such as a PostHog project.
2. Create a binding for the application and environment. Select the project and allow only the reads the app needs.
3. Have the app request the operation by binding ID. For a write, reuse the same request key when recovering from a timeout.

## Where to make changes

A connection identifies a provider account. A [binding](src/Bindings.ts) lets an application use selected operations on that account in a specific environment.

[Executions.ts](src/Executions.ts) handles approvals, deduplication, and receipts. [Sync.ts](src/Sync.ts) tracks progress for scheduled reads. Keep provider-specific code in [providers](src/providers) and inbound verification in [webhooks](src/webhooks).

## Check the result

Try a permitted read and inspect its receipt. Disable the binding and retry with a fresh request. If discovery works but the operation fails, compare its target and environment with the grant.

See [connections and grants](../../docs/connections/integrations.md) and the [behavior checks](../../apps/server/test/database/Integrations.test.ts).
