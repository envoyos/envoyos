# Connect an MCP client

Open **Intelligence → MCP** in Console. Copy the server URL into an OAuth-capable Streamable HTTP client. The URL looks like `https://mcp.example.com/mcp`. For local development, use the HTTPS port printed by `pnpm dev`.

Sign in as the owner. The access request opens on a separate page. Check the workspace, client ID and return address. Permissions start empty.

- **Select all** includes the current app permissions and connected tools. Future permissions require new consent.
- For one app, **Read only** includes read tools, skills, resources and prompts. **All** also includes write tools. Expand the app to adjust a category or an individual item. Search by name or description and expand an item to see its identifier.
- Open **Connected tools** to review account operations and their targets. Selecting a connected tool includes its authorized reports and the summary prompt. A client can access up to 50 apps and 250 connected operations.

Check **Selected only** before approving. Writes may need another approval when the client calls them. Choose **Allow access** to return to the client.

Access tokens last 15 minutes. Console issues renewable access by default. Each refresh replaces both tokens and restarts a 90-day inactivity period. Store the new pair together and serialize refreshes. Reusing a spent refresh token revokes that connection and closes its sessions. Clients without renewal must sign in again. Revoke a client from its row in Console.

## Client requirements

EnvoyOS serves MCP `2026-07-28` and `2025-11-25`. Follow [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization). A 401 challenge points to protected resource metadata. The issuer publishes `/.well-known/oauth-authorization-server`.

Use a public client with an HTTPS client ID metadata document on port 443. Serve JSON at a path on a public IPv4 host without redirects, query or fragment. Include `client_id` equal to the document URL, `client_name`, and exact `redirect_uris`. Use HTTPS callbacks or HTTP on a loopback IP with a port. For a local editor, use the pre-registered ID `envoyos-desktop` with `http://127.0.0.1:<port>/callback` or `http://[::1]:<port>/callback`. Dynamic registration and client secrets are unsupported.

Use authorization code with S256 PKCE. Send the full MCP URL as `resource` at authorization, exchange and refresh. Omit `scope`. Console records the selected items. Consent requests expire after ten minutes. Exchange the code within one minute. Send the OAuth access token in the Bearer header on each MCP request. Keep cookies and browser Origin headers off the MCP transport.

This beta requires a fresh database. Reconnect each client through OAuth. Static tokens no longer work.

## Publish app content

Declare content in the signed application manifest. Request the matching capabilities in `capabilities.required` or `capabilities.optional` and enable them at installation. The owner grants each item separately to each client. The top-level storage collections stay private.

```ts
mcp: {
  resources: [
    { name: "guide", description: "Mail guide", mimeType: "text/markdown", text: "# Mail" }
  ],
  prompts: [
    { name: "reply", description: "Draft a reply", arguments: ["recipient"], template: "Reply to {{recipient}}" }
  ],
  skills: [
    {
      name: "triage",
      description: "Sort mail",
      instructions: "Follow references/rules.md",
      files: [{ path: "references/rules.md", text: "Group by sender." }]
    }
  ]
}
```

Use `mcp.resources` for signed text or Markdown, `mcp.prompts` for templates and `mcp.skills` for packaged instructions. Keep the combined declarations within 256 KiB. Use lower-case names with digits and single hyphens. List every prompt argument once. Skill files can be Markdown, text or JSON under `references/` or `assets/`. EnvoyOS generates `SKILL.md`. Discover skills through the [Skills extension](https://skills.extensions.modelcontextprotocol.io/) and read files with `resources/read`. Content grants never authorize tool execution. Reconnect after an installation revision changes.

## Discover and call tools

Connected tools use dynamic discovery. Run `workspace.search` with an optional query and offset to browse 20 operations per page. Use `workspace.describe` with
`binding` and `operation` for the input and output schemas. Call `workspace.execute` with `binding`, `operation`, a unique `key`,
`input` and an optional `cursor`.
EnvoyOS checks the current revision and target. Reuse a key only when retrying the same request with the same client.

When a write needs approval, check `workspace.approvals`. The owner reviews `GET /system/executions/:id/review` and
posts the review digest and an `action` of `approve` or `reject` to `/system/executions/:id/decision`. Retry the
original request after approval. Revocation blocks retries. Cancellation cannot undo a change already sent to a provider.

Clients with resource access can list authorized snapshots through `workspace.resources` or `workspace://reports` and
read `workspace://reports/{id}`. Clients with prompt access can request `summarize` for the current grants.

## Inspect and revoke

Run `pnpm mcp clients` to list connections. In Console, open MCP to review permissions and recent activity. The owner API exposes `/clients`, `/grants`, `/sessions` and `/invocations` under `/system/mcp`.

An activity record ends in the execution receipt state, such as `completed`, `pending` or `unknown`. Helpers and
installed tools record `returned`, or the job's `failed`, `timed_out` or `cancelled` state. Before a receipt exists,
`denied` means a grant or input check refused the call and `failed` means a provider limit or server error stopped it.
A call that committed before its client or grant was revoked keeps its receipt state, but the client receives no data.
Check `GET /system/executions` before repeating that request with a new key.

For session-based clients, keep the returned `Mcp-Session-Id` across refreshes and use the latest access token. Sessions last up to an hour. Reinitialize on HTTP 404. Use transport DELETE or owner
`POST /system/mcp/sessions/:id/close` with the management ID to end one session. To disable the entire client,
use `POST /system/mcp/clients/:id/revoke`. HTTP 401 means the token failed validation. On HTTP 429, respect
`Retry-After`. Each client can make 60 requests per minute.

The owner routes under `/system/mcp` keep the Console session on business failures. They return HTTP 400 for an
invalid scope or tool list, 403 `Forbidden` when app access or a kill switch blocks the grant, 404 for an unknown
client or session, 409 when a binding target changed and 429 for rate limits. A 403 `Reauthorize` means the account needs to reconnect. Only an invalid owner session returns HTTP 401.

## Expose an installed tool

Declare a job with object input and output schemas and the `mcp.tools` capability. Add a tool with its local name, job, description and `read` or `write` risk to the manifest. Enable `jobs.run`, `mcp.tools` and the job's other grants. Start the [application worker](../execution/workers.md#run-an-installed-application-worker).

For a journal app that declares this tool, select `journal.append` when approving the client. A write waits for owner approval. The issuer records the installation revision on the scope and checks it again on each worker handoff. Reconnect after changing that installation. Cancelling a request cannot undo a write the app has already committed.
