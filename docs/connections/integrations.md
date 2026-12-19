# Connect an external account

Use an account binding to let an app call specific [provider operations](providers.md). To grant an app, agent or MCP client access to selected EnvoyOS operations, use a [workspace connection](../intelligence/README.md#delegate-tools).

A **connection** identifies a provider account or a reviewed API server. Core keeps any credential in the vault. A **binding** gives an app a named slot for one account, target and environment. Each **grant** permits one operation on that binding. Labels can repeat. Save the binding ID and revision with queued work.

This follows [Executor's account model](https://executor.sh/docs/concepts/providers-and-accounts). Apps call approved operations. Core builds each request from a built-in provider or an OpenAPI route selected by the owner. Apps cannot supply an arbitrary authenticated URL or read the credential.

## Configure a host

Use the [vault](../platform/identity.md) on every API and scheduler process. The installer creates a private key ring. For a [manual host](../operations/host.md), supply the encrypted ring before starting the services. Development Compose reads `.env.dev.local`. Keep these files private. Set `ENVIRONMENT` consistently on every process and in the operator shell. It defaults to `production`. Local Compose uses `development`.

Open `/docs` on the central API host. Use a system owner session, recent password or passkey verification for changes, and the session's `x-csrf` proof on POST requests. Use `connectionClient` from `@envoyos/client/Client` with the API origin for typed access.

1. Search `GET /system/integrations/operations?q=calendar`. Inspect `GET /system/integrations/operations/google.calendar.events.list` for input and output schemas.
2. Connect the account. Use the provider instructions below. Verify the returned identity in `GET /system/connections`.
3. POST `{"kind":"calendar"}` to `/system/connections/:id/targets`. Follow `next` using the `cursor` field. Choose an ID from this account.
4. POST to `/system/bindings`. Supply the registered app ID, slot name, environment from the account list, connection ID, target kind, target ID and operation names. Include the current revision to replace a slot.

```json
{
  "app": "alpha",
  "slot": "work-calendar",
  "environment": "development",
  "connection": "11111111-1111-4111-8111-111111111111",
  "kind": "calendar",
  "target": "work@example.org",
  "operations": ["google.calendar.events.list"]
}
```

For a separately installed app, use its installation UUID as `app`. Grant `connections.execute` for the operation and `connections.list` for discovery. The app lists its slots with resource `bindings` and executes with the binding UUID as its resource. The request must name that same UUID.

### Limit a slot

Pass an optional `policy` with the binding. Each omitted limit leaves that part of the provider operation unrestricted. Replacing a slot replaces its entire policy.

- `inputFields` allows only the listed top-level request keys. Required provider fields still apply.
- `outputFields` keeps only the listed top-level response keys, including their nested values. An empty array hides all fields.
- `destinations` allows exact recipient addresses for Gmail sends, Gmail drafts and Resend sends. Use a separate slot for other operations.
- `dailyCalls` counts admitted attempts across the slot, including provider failures and sync pages. Replacing the slot keeps its count. Previews, pending approvals and duplicate receipts cost no calls. Counts reset at midnight UTC.
- `expiresAt` is a Unix timestamp in milliseconds. In Console, open **Connections** → **App access**, turn on **Set expiration** and choose a local date and time. After expiry, queued calls and snapshot reads also lose access.

These controls apply to requests through EnvoyOS. Restrict network egress at the host or container if an app must never contact providers directly.

### Provider setup

[Register provider clients](#register-provider-clients) to enable OAuth in Console. To start from the API, POST `provider`, `label` and `operations` to `/system/connections/oauth`. Open the returned URL in the same browser. Providers other than Google return to `/accounts?oauth=<result>`. Use `GET /system/integrations/providers` to list the authentication methods each adapter supports.

- [Google and PostHog](providers.md). Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register the exact API URL ending in `/integrations/google/callback`. POST `label` and `operations` to `/system/connections/oauth` and navigate to the returned URL in the same browser. The callback expires in five minutes. It always returns to Console at `/accounts?google=<result>`, where the result is `connected`, `cancelled`, `signin`, `expired`, `incomplete`, `mismatch` or `failed`. Provider error text never reaches the browser. For PostHog, POST `label`, `key` and `origin` to `/system/connections/posthog`. Set `POSTHOG_ORIGINS` only for additional trusted HTTPS origins, separated by commas.
- [GitHub, Cloudflare and Vercel](developer-providers.md) and [Resend and Anthropic](communication-providers.md). POST `provider`, `label` and `key` to `/system/connections/token`. The server chooses the provider host. Use dedicated, restricted tokens where supported.

Owner and app integration routes return HTTP 401 `Unauthorized` only for a missing, expired or revoked session. Console signs out on that response. A grant, policy or kill switch refusal returns HTTP 403 `Forbidden`. A connection that lost consent or scopes returns HTTP 403 `Reauthorize`. Neither ends the session. Reconnect the account and retry.

### Connection health

A provider failure never ends a connection on its own.

- A rate limit marks the connection degraded and pauses calls until the provider's `Retry-After`, from 1 second to 1 hour. Without the header it waits 60 seconds.
- A server error, timeout or network failure counts as a failure and marks it degraded. From the third failure in a row, calls pause for 30 seconds, then double up to 15 minutes. A success clears the count.
- A missing record, a refused request or invalid input fails only that call.
- A 401 counts as a failure and asks the next health check to confirm the credential.
- A token endpoint that is rate limited or unavailable keeps the current token while it lasts. Refresh starts a minute before expiry.

Only lost consent moves a connection to `reauthorize`: the token endpoint answers `invalid_grant` or `invalid_scope`, a registered OpenAPI client is refused, a refresh drops a granted scope, a health check gets a 401 for a credential that read successfully, or the account's identity changed. A built-in provider that refuses its own client has a server configuration problem, so the connection stays active and the server logs the client ID setting to check. Console shows a degraded connection with its next retry time and a lost one as **Reconnect**.

Use `reconnect` with the connection ID for the same remote identity. When the new consent keeps every granted scope, app bindings, discovered targets and incoming webhook endpoints carry over, and runs pinned to a binding continue. When it drops a scope, the bindings become inactive and need a new grant. Calls reserved before the reconnect still fail. A different identity needs a separate connection. Anthropic and Resend keys identify the connection by the key itself, so reconnect with a new key to rotate it. Ordinary Google token refresh preserves bindings. Check health with `POST /system/connections/:id/test`. Disconnect at `POST /system/connections/:id/disconnect`. Local access stops first. Check the remote revocation status and revoke API keys at their issuer.

## Call an operation

Use `integrationClient` with the app's absolute API prefix and CSRF proof. A static app can use `https://api.example.com/<app>`. A proxied app can use its own origin plus `/api`.

Read `GET /<app>/integrations` and select a binding by slot. POST the following fields to `/<app>/integrations/execute`. Use a new key per logical action and per page. Reuse it only for an identical retry. The owner can use the same request in two ways.

- `POST /system/integrations/:app/preview` checks permissions and input without opening a secret, contacting a provider or consuming a call. It shows the target, field names, approval requirement and remaining daily allowance.
- `POST /system/integrations/:app/execute` starts a **real operation** under the same grants. For a credential health check, use `POST /system/connections/:id/test` instead. That check contacts the provider without sending a message.

```json
{
  "binding": "22222222-2222-4222-8222-222222222222",
  "revision": 1,
  "operation": "google.calendar.events.list",
  "key": "briefing-2026-12-12",
  "input": {}
}
```

A successful read returns a receipt, data and an optional next cursor. A replay returns the receipt without replaying private results. Recent history at `GET /system/executions` contains metadata only.

Writes return a pending receipt. Review `GET /system/executions/:id/review`. POST its exact digest and `action` of `approve` or `reject` to `/system/executions/:id/decision` within 15 minutes. To execute an approved action, resubmit the identical request through the original route. An unknown outcome requires checking the remote service. Record `confirmed` if it happened. Use `absent` only after verifying it did not happen.

Revoke a grant at `POST /system/bindings/:id/revoke` with the revision and operation. Omit the operation to revoke the whole slot. Any edit invalidates queued work pinned to the previous revision.

## Operate the scheduler

The scheduler and all-in-one roles check account health, recover interrupted executions and run read-only syncs. POST the execution fields without `key` to `/system/syncs/:app` and include `interval` in milliseconds, at least 60000. Each binding revision and operation has one schedule. Replacing it resets the snapshot. Apps read completed pages at `GET /<app>/integrations/syncs/:id`. The snapshot limit is 100 pages and 8 MiB. A larger snapshot stops the schedule with reason `TooLarge`. A failed page is retried after the interval, or after 1 minute doubled for each failure in a row when that is longer, up to 6 hours. `failures` counts them and resets on success. Only operations marked paged automatically follow cursors.

Dispatch admits up to 300 requests per provider per minute. Each account permits 90, each app on it 60 and each operation on it 40. Four requests can run concurrently on one account. Provider limits can impose longer cooldowns.

```sh
pnpm integrations providers
pnpm integrations operations --query github
pnpm integrations describe github.repository.get
pnpm connections list
pnpm bindings list
pnpm integrations history
pnpm syncs list
pnpm webhooks list
pnpm notifications unread
```

The operator uses trusted database access. Keep credentials out of command arguments. See [webhooks](webhooks.md) for signed relays and [notifications](../execution/notifications.md) for inbox routing, guest verification and channel setup.

## App account requests

Declare `connections.list` and `connections.execute` and include account requirements in the signed manifest.

```json
{
  "connections": [
    {
      "slot": "inbox",
      "provider": "google",
      "kind": "account",
      "purpose": "Find unread mail and prepare drafts for review.",
      "required": true,
      "multiple": false,
      "scope": "user",
      "operations": ["google.gmail.messages.list", "google.gmail.messages.get"],
      "optionalOperations": ["google.gmail.drafts.create"]
    }
  ]
}
```

Call `yield* connections.account("inbox")` to find active bindings. When empty, open the URL from `yield* connections.setup("inbox")` in the owner's browser. The owner chooses an account and discovers the target in Applications. Check `yield* connections.status(id)` before continuing. Requests expire after 15 minutes. A new installation revision requires a new grant. Multiple accounts use one binding per account. The owner can unlink each one separately. The example can request drafts but cannot send mail.

## Register provider clients

Settings shows the exact callback and missing server variables. Set the provider prefix followed by `_CLIENT_ID` and `_CLIENT_SECRET` on the API and worker. Restart both. Use a public client ID for Resend. Register each callback exactly. Keep API keys for Anthropic, private PostHog instances and hosts without an OAuth registration.

- Google selects scopes from the requested operations.
- GitHub uses expiring GitHub App user tokens. Install the app on selected repositories and set `GITHUB_INSTALLATION_ID`. Discovery lists repositories in that installation for the signed-in user.
- Vercel requires offline access and permissions for the requested teams and projects.
- Resend requires full access to discover domains. Create a new connection when replacing its authorization.
- Cloudflare and US PostHog use space-separated `CLOUDFLARE_CLIENT_SCOPES` and `POSTHOG_CLIENT_SCOPES`. Include profile and discovery access, refresh access and the permissions needed by the app.

The owner signs in at the provider. The server checks session, callback, state and PKCE, then stores the refresh token in the vault. Local disconnect takes effect even if the provider cannot confirm revocation. Revoke unconfirmed grants at the provider.

## Tools and approvals

Choose a binding in Tools. Review the generated fields or edit JSON. Check the request, then run it. History shows requests and approval decisions. A write waits for owner review. The encrypted request is retained until dispatch, rejection or expiry. Resume SDK requests with `connections.resume(bindingId, receiptId)`. MCP clients can call `workspace.resume` for their own approved receipts. A repeated original request uses the same key. Never assign a new key to an uncertain write.

Account setup is a separate permission. An agent can return a setup link for a selected slot. An MCP client can use `workspace.connect` with the exact setup name exposed in its tool description. A new binding still needs a new delegation. Console can save named sets of permission IDs in this browser. Applying a set selects only matching revisions and the owner reviews it each time.

## Save a workflow

Run tools from Console with a recently verified session. In execution history, choose **New workflow** and add up to 20 successful calls in order. Core keeps Console inputs encrypted for 24 hours. Review each input, account and target before granting background access. A saved workflow gets its own encrypted copy until you delete it. User-scoped app slots are ineligible.

Choose manual runs, an interval, or an event. The API also accepts a zoned cron rule or a future timestamp. Webhooks match verified deliveries across the workspace. Upload and sync events match the specified app. Events start a run with the saved inputs. Event payloads and earlier responses never become arguments.

Core coalesces missed scheduled occurrences into a single run. Pausing skips new triggers and holds queued work. Each step checks its original binding and needs a separate decision for a write. Approve in execution history within 15 minutes. A failure ends that run. Choose whether to pause future runs or wait for the next trigger. An uncertain outcome always pauses the workflow. Check the provider before starting a new run. Deleting a workflow removes its schedule, sealed inputs and run list. Execution receipts remain in history.

## Import an OpenAPI account

In Console, open **Tools → Import OpenAPI** or choose **OpenAPI** in **Connect account**. Paste JSON or YAML. Console uses the first server unless you enter a different base URL. Verify the destination and select the operations you trust. Expand **Skipped** to see why an operation is unavailable. Use a unique lowercase namespace for each account. Never put credentials in the document.

### Sign in with OAuth

Choose **Set up OAuth** for an OAuth authorization code or OpenID Connect scheme. For HTTP bearer operations, choose either OAuth or a token. Select operations from one OAuth scheme at a time.

1. Choose **Check OAuth settings**. Core looks up the API’s protected resource metadata, then checks the issuer’s OAuth or OpenID Connect metadata. You can supply the issuer or choose **Review or enter URLs** to enter HTTPS endpoints directly.
2. Verify the issuer and every endpoint before continuing. Console offers a saved or host-configured client first. Otherwise it offers a client metadata document or dynamic registration when the provider advertises support. The metadata document requires a publicly reachable API host.
3. For manual setup, register the exact **Redirect URI** shown in Console with the provider. Enter the client ID. Choose a public client or supply a secret in the header or form, as required by the provider.
4. Check the required scopes and select any extra scopes. Some providers require `offline_access` to issue a refresh token. Choose **Continue to sign in** and finish in the same browser within five minutes.

Core uses authorization code with S256 PKCE and accepts bearer access tokens. It seals client credentials separately from each account’s tokens. You can reuse the client with another namespace for the same API and authorization settings. To provision clients on the host, set `OPENAPI_OAUTH_CLIENTS` to a JSON object keyed by exact redirect URI. Each value needs `id`, `method` (`none`, `client_secret_basic` or `client_secret_post`) and `secret` (empty for a public client).

Core renews expiring tokens in the background and on use when the provider issued a refresh token. On a 401 it can refresh and retry a read once. It never retries a write automatically. If access expires without renewal or the provider drops a requested scope, reconnect in **Accounts** and grant app access again. Disconnect blocks local use immediately. If remote revocation is unverified, revoke access at the provider too.

### Grant access and run a tool

Choose **Grant app access**. Pick an app, name the slot and discover the server target. Console reads the environment from the server. Select the operations this app needs and save. Under **Run a connected tool**, select the slot, open **Preview request** and check the input before running it.

A recently verified owner can POST JSON to `/system/connections/openapi` with `document` (an OpenAPI object), `server` (a public HTTPS URL including the base path), `label`, `namespace` and `selected` (operation IDs). Supply `key` separately for a static bearer token or header API key. These imports make no network requests.

For OAuth, POST the server origin and discovery settings to `/system/connections/openapi/discovery`. Then POST the import as `source` with the reviewed `discovery`, `callback`, client `mode`, authentication `method` and `scopes` to `/system/connections/openapi/authorize`. Open the returned URL in the owner’s browser. To reconnect, send only `reconnect` with the account ID.

Core saves only the selected route definitions and seals the credential in the vault. Discover the `server` target and grant operations such as `openapi.library.listBooks` through App access. An installed app can request these names with provider `openapi` and kind `server`. Each execution checks the grant and resolves the reviewed hostname to a public IPv4 address. Redirects are refused. Only GET runs without approval. Disconnect the account to retire the routes before replacing a definition or key. A new import needs new grants.

Supported documents use OpenAPI 3.0 or 3.1, up to 1 MiB and 250 selected operations. Supported methods are GET, POST, PUT, PATCH and DELETE. Supply scalar path and query parameters as top-level fields and a JSON request body as `body`. Core checks required fields, types, simple enum, size and numeric limits. The provider enforces other constraints and response schemas. Use inline or local component schemas. External references, recursive models, per-operation servers and multipart uploads require a different integration.

## Sign and install tools

Tool-only releases give clients versioned names for existing operations. They need no image, worker or database. Save this example as `metrics.json`.

```json
{
  "profile": "tools",
  "id": "metrics",
  "version": 1,
  "format": "mcp",
  "host": "https://us.posthog.com",
  "document": {
    "tools": [
      {
        "name": "report",
        "inputSchema": {
          "type": "object"
        }
      }
    ]
  },
  "tools": [
    {
      "name": "daily",
      "from": "report",
      "operation": "posthog.analytics.summary"
    }
  ]
}
```

Sign with a private Ed25519 key. Use the same publisher key for upgrades. Generate it once and keep it outside the project.

```sh
envoyos app keygen ../publisher.pem
envoyos app sign-tools metrics.json --key ../publisher.pem --output signed.json
```

In **Tools → Tool releases**, paste the signed file and import it for review. An MCP client may also submit a signed draft with `workspace.propose` for its delegated operations. Check the publisher fingerprint with the author, then review the host, target, operation, permissions and risk. Only a recently verified owner can activate a draft. Upgrade with a higher integer version. Deactivating a release removes its names. Remove the original app grant to withdraw access to the underlying operation.

Use a trimmed snapshot under 64 KiB. Each `from` must identify a unique operation in the snapshot.

- `mcp` accepts a remote server’s `tools/list` result with tool names and input schemas.
- `openapi` accepts OpenAPI 3 with one HTTPS server and operation IDs. Match `from` to an `operationId`.
- `graphql` accepts introspection results. Match `from` to a root query or mutation field.

The signature covers the snapshot and mapping. Core pins the adapter’s schemas, permissions and host. Imported text never selects a network route. Signed aliases refer to built-in operations. To use new HTTP routes, [import an OpenAPI account](#import-an-openapi-account). PostHog connections must match the approved instance. Use `workspace.search` to find `tools.metrics.v1.daily`, then `workspace.describe` and `workspace.execute` with its binding. A release cannot add account permissions.

## Run a bounded program

Use `workspace.execute` for one ordinary call. For a sequence or a filtered result, call `workspace.program`. Replace the binding with one returned by search and choose a unique key for the task.

```json
{
  "key": "weekly-report-1",
  "steps": [
    {
      "binding": "00000000-0000-4000-8000-000000000001",
      "operation": "posthog.analytics.summary",
      "input": {},
      "path": ["results"],
      "take": 10
    }
  ]
}
```

Each step can copy a previous result into its input with `links: [{ "step": 0, "path": ["0", "id"], "field": "id" }]`. Steps start at zero. The interpreter selects `path`, filters an array with `where: { "path": ["status"], "equals": "open" }`, takes the first `take` rows and projects each row with `map: ["id"]`. A missing path returns null. The response contains receipt IDs and the final value.

The interpreter accepts only these JSON operations. There is no script evaluation, filesystem or network primitive. Each submission has 30 seconds, up to eight calls and 32 KiB of program text. Each step permits up to 64 KiB of input, 2 MiB of provider data, 20,000 array rows for filtering and 64 KiB of retained output. Core rechecks grants before releasing results and stores encrypted checkpoints for 30 minutes.

A write returns a pending receipt. After approval, resubmit the identical program with the same key within the approval window. Completed steps reuse their checkpoints. If a checkpoint is missing or an outcome is uncertain, check history before starting anything new.
