# @envoyos/mcp

A streamable HTTP Model Context Protocol server for clients the owner approves. A client sees and calls only the integration operations, installed app tools, resources, prompts and skills the owner granted it. The server speaks protocol versions `2026-07-28` (sessionless) and `2025-11-25` (sessions, at most 200 in memory).

## Modules

- [Server.ts](src/Server.ts): `server(audience, apps, consoleOrigin)` is the layer that registers tools, resources and prompts under `/mcp`. A reply that waits for the owner links the approval in Console.
- [Authorization.ts](src/Authorization.ts): `authorizationRoutes` serves OAuth 2.1 discovery for public clients. Clients identify by a client ID metadata document and use PKCE S256.
- [OAuth.ts](src/OAuth.ts): single-use browser consent and the token exchange. Access tokens last 15 minutes. Refresh tokens rotate and expire after 90 days idle. Replaying a refresh token within 10 seconds returns the same pair once. Any later reuse revokes the client.
- [Access.ts](src/Access.ts): authenticates each request, enforces 60 requests per minute per client and pins a session to its client. `recheck` runs again before dispatch and before returning data from a long operation. An installed-app scope drops when the app's release changes or gains a capability, until the owner approves again.
- [Clients.ts](src/Clients.ts): owner controls: `approve`, `revoke`, `list`, `sessions`, `history`, `grants` and `tools`.
- [Catalogue.ts](src/Catalogue.ts): scoped discovery and approval status, without provider credentials. A client with `discovery: "dynamic"` gets compact discovery tools instead of the full list.
- [Installed.ts](src/Installed.ts): installed app tools. A call runs only on the owning release's worker, and client scopes are checked again on each lease.
- [Content.ts](src/Content.ts): adds an installation's signed resources, prompts and skills on first use, with per-request visibility checks.
- [Program.ts](src/Program.ts): `workspace.program`, a bounded sequence of up to eight delegated calls. Each finished step is sealed, so a retry with the same key resumes after the last sealed step.
- [HeldRuns.ts](src/HeldRuns.ts): calls that wait for the owner, so a client gets the result of an approved call without asking again.
- [Invocation.ts](src/Invocation.ts): redacted audit records and tool errors.
- [Retention.ts](src/Retention.ts) and [Schema.ts](src/Schema.ts): retention targets and the `mcp` PostgreSQL schema. Tokens are stored as digests.

The server mounts MCP in [modules/mcp/Http.ts](../../apps/server/src/modules/mcp/Http.ts), apart from the cookie-authenticated owner APIs. The MCP and OAuth paths answer only on the MCP host and refuse a request with an `Origin` header ([Origin.ts](../../apps/server/src/platform/http/Origin.ts)).

## Tests

```sh
pnpm test:database apps/server/test/database/McpAuthorization.test.ts apps/server/test/database/McpClients.test.ts apps/server/test/database/McpTools.test.ts
```

`McpContent`, `McpApprovals` and `McpInstalledTools` in the same folder cover the rest. `pnpm test:database` starts PostgreSQL clusters in Docker. The package has no tests of its own.

## Used by

`apps/server` (the MCP origin and the owner routes in Console). [@envoyos/operations](../operations/README.md) reads its schema for the MCP panel, and [@envoyos/recovery](../recovery/README.md) revokes clients in a restored cluster.
