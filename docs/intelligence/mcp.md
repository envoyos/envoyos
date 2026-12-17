# Connect an MCP client

Open **MCP** in Console and create a client. Select only the tools it needs. Configure a [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) client with `https://mcp.example.com/mcp`. For local work, use `https://mcp.os.localhost:<port>/mcp` with the HTTPS port printed by `pnpm dev`. A token belongs to one endpoint.

## Issue a token

Sign in as the owner and verify your identity again. On the API host, send `POST /system/mcp/clients` with the owner
session, browser origin and system `x-csrf` proof. Replace the example app, binding ID, revision and target with
values from an active binding.

```json
{
  "name": "Analytics reader",
  "scopes": [{ "app": "alpha", "resources": true, "prompts": true }],
  "discovery": "direct",
  "lifetime": 3600,
  "grants": [
    {
      "app": "alpha",
      "binding": "652dd3f0-9f4f-4dad-bd33-adeecf8ef909",
      "revision": 1,
      "operation": "posthog.analytics.summary",
      "target": "11"
    }
  ]
}
```

Choose up to 250 binding grants. Each must belong to a selected app. A scope with `native` set to `read` or `write` can use the app's own tools without bindings. Set `tools` to an explicit list of allowed native names to narrow access. For example, `{"app":"studio","native":"read","tools":["studio_memory_list"],"resources":true,"prompts":false}` allows one tool and Studio resources. Omit the list to allow all tools at the selected level. Use `dynamic` discovery to list only the helpers for connected providers. Native tools still appear individually.

Read `GET /system/mcp/catalogue` for installed tools, prompts, skills and resources.

Choose a lifetime of 60–31,536,000 seconds. Store the returned `token` in the client's secret store
immediately. EnvoyOS saves only its digest. Send `Authorization: Bearer <token>` on every MCP request. The MCP host
rejects cookies and Origin headers. To rotate a token or change grants, issue a new client and revoke the old one.

## Discover and call tools

Run `workspace.search` with an optional query and offset to browse 20 operations per page. Use `workspace.describe` with
`binding` and `operation` for the input and output schemas. Call the named tool with `binding`, a unique `key`,
`input` and an optional `cursor`. Alternatively, call `workspace.execute` with the same arguments plus `operation`.
EnvoyOS checks the current revision and target. Reuse a key only when retrying the same request with the same client.

When a write needs approval, check `workspace.approvals`. The owner reviews `GET /system/executions/:id/review` and
posts the review digest and an `action` of `approve` or `reject` to `/system/executions/:id/decision`. Retry the
original request after approval. Revocation blocks retries. Cancellation cannot undo a change already sent to a provider.

Clients with resource access can list authorized snapshots through `workspace.resources` or `workspace://reports` and
read `workspace://reports/{id}`. Clients with prompt access can request `summarize` for the current grants.

## Inspect and revoke

Run `pnpm mcp clients`, `pnpm mcp grants` or `pnpm mcp tools <client-id>` to inspect access. Use `pnpm mcp sessions`
and `pnpm mcp history` for the latest 100 sessions and tool activity records. The owner API exposes the same records
under `GET /system/mcp/clients`, `/grants`, `/sessions` and `/invocations` relative to `/system/mcp`.

An activity record ends in the execution receipt state, such as `completed`, `pending` or `unknown`. Helpers and
installed tools record `returned`, or the job's `failed`, `timed_out` or `cancelled` state. Before a receipt exists,
`denied` means a grant or input check refused the call and `failed` means a provider limit or server error stopped it.
A call that committed before its client or grant was revoked keeps its receipt state, but the client receives no data.
Check `GET /system/executions` before repeating that request with a new key.

For session-based clients, keep the returned `Mcp-Session-Id` with the same bearer token. Sessions expire after an
hour or when the token expires, whichever comes first. Reinitialize on HTTP 404. Use transport DELETE or owner
`POST /system/mcp/sessions/:id/close` with the management ID to end one session. To disable the entire client,
use `POST /system/mcp/clients/:id/revoke`. HTTP 401 means the token failed validation. On HTTP 429, respect
`Retry-After`. Each client can make 60 requests per minute.

The owner routes under `/system/mcp` keep the Console session on business failures. They return HTTP 400 for an
invalid scope or tool list, 403 `Forbidden` when app access or a kill switch blocks the grant, 404 for an unknown
client or session, 409 when a binding target changed and 429 for rate limits. A 403 `Reauthorize` means the account needs to reconnect. Only an invalid owner session returns HTTP 401.

## Expose an installed tool

Declare a job with object input and output schemas and the `mcp.tools` capability. Add a tool with its local name, job, description and `read` or `write` risk to the manifest. Enable `jobs.run`, `mcp.tools` and the job's other grants. Start the [application worker](../execution/workers.md#run-an-installed-application-worker).

For a journal app that declares this tool, select `journal.append` when creating the client. A write waits for owner approval. The issuer records the installation revision on the scope and checks it again on each worker handoff. Issue a new token after changing that installation. Cancelling a request cannot undo a write the app has already committed.
