# @envoyos/integrations

Private. Connected accounts. The owner connects a provider account once, then grants each app selected operations on it in one environment. Credentials stay on the server. Every call leaves a receipt. Server only. Its tables live in the `integrations` and `webhooks` schemas ([Schema.ts](src/Schema.ts), [webhooks/Schema.ts](src/webhooks/Schema.ts)).

## Concepts

- A **connection** is one provider account: an OAuth grant, an API token, a PostHog key, the local workspace or an imported OpenAPI service. Its secret is sealed in the vault.
- A **binding** gives one app a slot on a connection in one environment, with a discovered target (such as a PostHog project) and per-operation grants. Replacing a binding invalidates its old grants.
- An **execution** is one idempotent call, keyed by the app. A read runs at once. Any other operation waits as a `pending` receipt until the owner approves it, and the app resubmits the same key to resume.

## Modules

- [connections/](src/connections): `connectOAuth`, `connectToken`, `importOpenApi`, `save`, `disconnect`, `discoverTargets` and owner metadata. Disconnecting disables local grants before revoking at the provider.
- [Bindings.ts](src/Bindings.ts): `assign`, `resolve`, `list` and `revoke`. `resolve` rechecks account, vault, target, environment and operation before each dispatch.
- [executions/](src/executions): `preview` and `invoke` ([Invoke.ts](src/executions/Invoke.ts)), owner `decide` and `resume` ([Approvals.ts](src/executions/Approvals.ts)), history, and `sweep` for stale approvals and interrupted receipts.
- [Sync.ts](src/Sync.ts): scheduled read-only syncs with encrypted page cursors.
- [Setup.ts](src/Setup.ts): an installed app's request to connect an account to a manifest slot. It expires after 15 minutes.
- [Health.ts](src/Health.ts) and [Failures.ts](src/Failures.ts): health probes and what a provider failure means for its connection. Only a confirmed loss of consent moves a connection to `reauthorize`.
- [Catalogue.ts](src/Catalogue.ts) and [ToolPackages.ts](src/ToolPackages.ts): searchable operation metadata and signed tool package imports.
- [providers/](src/providers): the built-in providers (Google, GitHub, Vercel, Cloudflare, PostHog, Resend, Anthropic and the workspace), OAuth, OpenAPI routes and the authenticated transport. Provider hosts are fixed. Only PostHog accepts a configured instance.
- [webhooks/](src/webhooks): signed provider relays in ([Incoming.ts](src/webhooks/Incoming.ts)) and owner endpoints out ([Outgoing.ts](src/webhooks/Outgoing.ts)), both Standard Webhooks v1. An outgoing delivery fails after the tenth attempt, and the owner can retry it.
- [OutboundHttp.ts](src/OutboundHttp.ts) and [PublicAddress.ts](src/PublicAddress.ts): the one HTTP client policy for every request Core sends out (30 second header timeout, no trace propagation), and DNS pinning to a public IPv4 address.
- [Retention.ts](src/Retention.ts) and [Purge.ts](src/Purge.ts): receipt and setup retention, and app purge.

## Configuration

Read in [IntegrationsConfig.ts](src/IntegrationsConfig.ts):

- `<PROVIDER>_CLIENT_ID`, `<PROVIDER>_CLIENT_SECRET` and `<PROVIDER>_CLIENT_SCOPES` for each OAuth provider: `GOOGLE`, `GITHUB`, `VERCEL`, `RESEND`, `CLOUDFLARE` and `POSTHOG`.
- `POSTHOG_ORIGINS`, `WEBHOOK_DESTINATIONS`, `OPENAPI_OAUTH_CLIENTS` and `GITHUB_INSTALLATION_ID`.
- `ENVIRONMENT` (default `production`), and `PROVIDER_FIXTURE_ORIGIN` with `FIXTURES=true`.

## Test

```sh
pnpm vitest run core/integrations
pnpm test:database apps/server/test/database/IntegrationBindings.test.ts apps/server/test/database/IntegrationApprovals.test.ts apps/server/test/database/Webhooks.test.ts
```

The second line needs Docker. The other database cases are in `apps/server/test/database/Integration*.test.ts`. The HTTP routes live in [the server integrations module](../../apps/server/src/modules/integrations).

`@envoyos/agents`, `@envoyos/mcp`, `@envoyos/ai`, `@envoyos/workflows`, `@envoyos/notifications` and the server depend on it.
