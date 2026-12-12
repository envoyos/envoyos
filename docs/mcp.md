# Connect an MCP client

Use a native [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) client with
`https://mcp.envoyos.xyz/mcp`. For development use `https://mcp.envoyos.localhost/mcp` with your configured HTTPS
port. Each token works on one endpoint and delegates operations from one app.

## Issue a token

Sign in as the owner and verify your identity again. On the API host, send `POST /system/mcp/clients` with the owner
session, browser origin and system `x-envoyos-csrf` proof. Replace the example app, binding ID, revision and target with
values from an active binding.

```json
{
  "name": "Analytics reader",
  "app": "alpha",
  "lifetime": 3600,
  "resources": true,
  "prompts": true,
  "grants": [
    {
      "binding": "652dd3f0-9f4f-4dad-bd33-adeecf8ef909",
      "revision": 1,
      "operation": "posthog.analytics.summary",
      "target": "11"
    }
  ]
}
```

Choose 1–250 grants and a lifetime of 60–31,536,000 seconds. Store the returned `token` in the client's secret store
immediately. EnvoyOS saves only its digest. Send `Authorization: Bearer <token>` on every MCP request. The MCP host
rejects cookies and Origin headers. To rotate a token or change grants, issue a new client and revoke the old one.

## Discover and call tools

Run `envoyos.search` with an optional query and offset to browse 20 operations per page. Use `envoyos.describe` with
`binding` and `operation` for the input and output schemas. Call the named tool with `binding`, a unique `key`,
`input` and an optional `cursor`. Alternatively, call `envoyos.execute` with the same arguments plus `operation`.
EnvoyOS checks the current revision and target. Reuse a key only when retrying the same request with the same client.

When a write needs approval, check `envoyos.approvals`. The owner reviews `GET /system/executions/:id/review` and
posts the review digest and an `action` of `approve` or `reject` to `/system/executions/:id/decision`. Retry the
original request after approval. Revocation blocks retries. Cancellation cannot undo a change already sent to a provider.

Clients with resource access can list authorized snapshots through `envoyos.resources` or `envoyos://reports` and
read `envoyos://reports/{id}`. Clients with prompt access can request `summarize` for the current grants.

## Inspect and revoke

Run `pnpm mcp clients`, `pnpm mcp grants` or `pnpm mcp tools <client-id>` to inspect access. Use `pnpm mcp sessions`
and `pnpm mcp history` for the latest 100 sessions and tool activity records. The owner API exposes the same records
under `GET /system/mcp/clients`, `/grants`, `/sessions` and `/invocations` relative to `/system/mcp`.

For session-based clients, keep the returned `Mcp-Session-Id` with the same bearer token. Sessions expire after an
hour or when the token expires, whichever comes first. Reinitialize on HTTP 404. Use transport DELETE or owner
`POST /system/mcp/sessions/:id/close` with the management ID to end one session. To disable the entire client,
use `POST /system/mcp/clients/:id/revoke`. HTTP 401 means the token failed validation. On HTTP 429, respect
`Retry-After`. Each client can make 60 requests per minute.
