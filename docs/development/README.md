# Run a local workspace

Use the Node and pnpm versions in [package.json](../../package.json) and a local Docker engine with Compose 2.23.1 or newer. From the repository root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed Home URL and [enroll the owner](../platform/identity.md#enroll-the-owner). For UI work without a database, skip Docker and [open a preview](#screen-previews). See [checks](ci.md) before submitting changes.

| Command             | Result                                                                        |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`          | Start HTTPS, the API, PostgreSQL and SeaweedFS. Wait for healthy services.    |
| `pnpm dev --valkey` | Enable the [shared cache](../platform/workspace.md) with Valkey.              |
| `pnpm dev:stop`     | Remove this checkout's containers and network. Keep its database and objects. |

The first start generates credentials and stable loopback ports in `.env.dev.local`. Keep this file private and retain it with the volumes. PostgreSQL reads its initial password only when creating the database. Changing a password in this file does not rotate it in an existing volume.

The CLI prints the Compose project and ports. It derives the project name from the checkout's absolute path. Separate worktrees get separate networks and volumes. Moving a checkout changes the project name. Stop the old project before moving it and keep its original project name for recovery.

## Connect locally

Use the generated values in place of the redactions below. Each service listens on `127.0.0.1`. These credentials are for disposable local use only.

```dotenv
PG_PORT=<postgres-port>
S3_PORT=<s3-port>
VALKEY_PORT=<valkey-port>
PG_PASSWORD=<redacted>
RUNTIME_PASSWORD=<redacted>
MIGRATOR_PASSWORD=<redacted>
ENGINE_PASSWORD=<redacted>
S3_SECRET=<redacted>
VALKEY_PASSWORD=<redacted>
```

- PostgreSQL 19 has user `workspace`, database `workspace` with the vector extension, and a separate `engine` database. This local bootstrap user has administrative privileges. The API connects as `runtime`. See [database operations](../platform/database.md) for roles and migrations.
- Use path-style S3 requests over HTTP with access key `workspace`, region `us-east-1` and bucket `workspace`.
- Valkey uses the default user and the generated password. Treat cached entries as disposable.

## Resolve a port conflict

Read the conflicting address in the Docker error. Run `pnpm dev:stop` in the affected checkout. Change only the conflicting port in `.env.dev.local` to a free high port. Start again. Leave the other process running.

To switch off an already running Valkey container, stop the checkout and start it without the flag. The CLI never deletes named volumes.

## Reset disposable data

This permanently removes the selected development project's database and objects. Record the exact project ID printed by the CLI. Run `pnpm dev:stop`. Verify the project label and volume names before removing anything. Replace the placeholder with your recorded ID.

```sh
project='workspace-<checkout-id>'
docker volume ls --filter "label=com.docker.compose.project=$project"
docker volume rm "${project}_database" "${project}_objects"
```

Start again with `pnpm dev` to initialize fresh volumes with the same local credentials.

## Open the local sites

Run `pnpm dev` after changes. It builds the sites and the server, then prints the HTTPS URLs. Caddy listens on the PostgreSQL port plus three. Set `HTTPS_PORT` in the shell to override it. If local DNS needs help, map `tide.os.localhost`, `ui.os.localhost`, `mcp.os.localhost`, `alpha.os.localhost`, `beta.os.localhost`, `api.os.localhost`, `os.localhost`, `console.os.localhost`, `share.os.localhost` and `storage.os.localhost` to `127.0.0.1`.

Caddy issues local certificates. The CLI leaves system trust unchanged. To inspect a site with curl, copy the public development CA from your checkout's edge container. Use the project name printed by the CLI.

```sh
docker cp "${project}-edge-1:/data/caddy/pki/authorities/local/root.crt" .personal-os/root.crt
curl --cacert .personal-os/root.crt "https://api.os.localhost:${port}/openapi.json"
```

Alpha calls the central API at `/alpha/example`. Beta opts into a same-origin proxy at `/api/example`. Caddy rewrites it to `/beta/example`. The server checks the host and browser origin against the enabled app's prefix. Use `DISABLED=beta pnpm dev` to remove Beta and its API. Run `pnpm dev` again to restore it.

Scalar runs at `/docs` on the API host. Follow [identity setup](../platform/identity.md) to sign in. Owner routes require a system session. Public liveness and readiness probes expose only `ok`. The server accepts up to 64 concurrent requests and 64 KiB per JSON body. Per minute, one process allows 600 reads, 120 ordinary writes, 30 passkey or pairing verification requests and 60 visits to Scalar.

## Run the server and tests

For the standalone API, set `DATABASE_URL` for the runtime role on a migrated database. Run `pnpm build` then `pnpm start`. Defaults are `BIND=127.0.0.1`, `PORT=8080`, `DOMAIN=os.localhost`, `HTTPS_PORT=443`, `ROLE=all`, `REVISION=development` and `FIXTURES=false`. Set the HTTP Host to the configured API host. SIGTERM stops admission and allows five seconds for active requests.

Run `pnpm test:unit`, `pnpm test:integration` or `pnpm test:http` for a server suite. Run `pnpm test` for the Docker-free suites. Run `pnpm test:database` for disposable PostgreSQL tests. To run Chromium, install it once with `pnpm --filter @envoyos/e2e exec playwright install chromium --only-shell`, then run `pnpm dev` and `pnpm test:browser`. The tests accept the local certificate and expect both fixture apps. The full enrollment test requires a disposable installation and the private `TEST_BOOTSTRAP` value. Use the [CI setup](../../.github/workflows/ci.yml) to include it. Failure traces stay under `research/scratchpad/playwright`.

## Local connected accounts

`pnpm dev` adds a random `DEV_VAULT_KEY` to the private `.env.dev.local` file without replacing existing passwords. The development server uses it only with fixtures enabled. Keep this file with the local volumes. Losing it makes saved local credentials unreadable. Set optional provider configuration in `.env.dev.local`, then rerun `pnpm dev`. See [connected accounts](../connections/integrations.md).

## Inspect local telemetry

Run `pnpm dev --telemetry` for the private monitoring stack. Use `pnpm dev --full` to include Valkey too. Open Grafana at http://127.0.0.1:33000 as admin using the generated `GRAFANA_PASSWORD` in `.env.dev.local`. Keep that file private. Stop the stack with `pnpm dev:stop` before switching back to `pnpm dev`.

Keep optional server overrides in the same `.env.dev.local` file. Leave external destinations unset for local work. See [monitoring](../operations/monitoring.md), [error reporting](../operations/errors.md) and [trace inspection](../operations/tracing.md).

## Application development

Run `pnpm personal-os create app studio --preview` to inspect the files. Omit `--preview` to generate an independent frontend. Choose `--system` for system styling or `--headless` for a domain package. Run `pnpm install` and `pnpm dev` after registration. Use `pnpm personal-os dev studio` to rebuild one existing frontend. Each app stores local notes in its own research folder.

Add `--server` to generate an adapter at `apps/server/src/modules/studio/Runtime.ts` and register it in `apps/server/src/modules/Installed.ts`. The adapter starts empty. Return Effect layers for HTTP routes, workers, scheduling and native MCP services. Share a single services layer between them. See the Tide adapter for an example. `DISABLED` excludes disabled apps from startup, search and native MCP grants. Recovery skips product startup.

Declare native MCP tools, resources and prompts in the adapter's `mcp` catalogue and registrations. Enforce grants in the registration middleware. Only one app can own the Telegram receiver.

For a product event, add an entry such as `{"name":"studio.page.saved","resource":"page","version":1,"search":true}` to the product's `events` array in `packages/protocol/src/products.json`. Call `publish` from `@envoyos/events/Outbox` in the transaction that saves the page. For searchable events, supply an adapter `search` provider for that resource. Implement `load` for event delivery, `enumerate` for rebuilds and `resolve` to recheck read access.

The owner can inspect capabilities, storage, schedules and the last 50 attempts per app at `GET /system/workloads`. Use `scheduled` and `recordAttempt` from `@envoyos/database/Workloads` for product crons and workflows. PostgreSQL keeps 30 days of timings and sampled trace IDs without job payloads. A worker missing five minutes of heartbeats appears interrupted.

The following changes require fresh owner verification and create audit records.

- `POST /system/workloads/schedule` with `app`, `name` and `paused` controls future runs. A paused or disabled schedule has no next run. Set `TIDE_SCHEDULES_ENABLED` consistently on the scheduler and API.
- `POST /system/workloads/capability` with `app`, `capability` and `blocked` controls storage writes, MCP or search visibility. Use `storage`, `mcp` or `search`. Blocking MCP suspends clients with that app in scope, including multi-app clients. Storage cleanup remains available.
- `POST /system/storage/quota` with `app`, `previous` and `limit` in bytes covers managed uploads and Tide objects. A stale limit or a limit below stored and pending bytes returns 409. Use `charge` from `@envoyos/storage/uploads/Native` for product-owned keys.

Use `pnpm personal-os create widget studio recent` for a widget descriptor. The same syntax accepts command, job and integration. These are declarations. Scheduling, provider grants and execution need explicit implementation. The central registry is under packages/protocol/src/products.json. Generation writes it last. If interrupted, inspect the reported paths and pending registry before retrying.

Each router owns one React runtime per principal, app and grant revision. Share a query between its loader and component, then discard the runtime on revocation. Use separate upload checkpoint slots for concurrent files. Preferences belong to the current origin.

## Terminal

Set `OS_DOMAIN` to your installation hostname. Set `HTTPS_PORT` if you use a port other than 443. Run `pnpm personal-os doctor`, then `pnpm personal-os login`. Review the pairing code at `/auth` on Home. The OS credential store holds the read-only token for up to 30 days.

Use `apps list`, `apps inspect <id>`, `jobs list`, `machines`, `backup status` and `logs --follow` after `pnpm personal-os`. Add `--json` for scripts. Clients, invites, shares and bindings support list and revoke by ID. Confirm changes in the browser. Logout revokes the current device. Run migrations separately with the privileged operator profile.

## UI catalog

Run `pnpm --filter @envoyos/uikit dev` and open [the catalog](http://localhost:4000). Search by page name. The footer switches between light, dark and system appearance. The choice persists in this origin's local storage.

Import components by entry point, such as `@envoyos/ui/button`. For Tailwind apps, follow the plugin and source setup in `apps/uikit/vite.config.ts` and `apps/uikit/src/styles.css`. Set light tokens in `packages/ui/src/styles/index.css` and dark overrides in `dark.css`. Keep the swatches in `pages/foundations/colors.tsx` in sync.

Add catalog pages under `apps/uikit/src/pages/<section>/`. Each exports page metadata and a default component. Keep application-specific screens in their own apps. The catalog contains shared components. Each app owns its preview scenarios. Home, Auth, Share and generated system apps use the same tokens and components through `@envoyos/ui/system.css`. This entry scans all shared controls. Use `@envoyos/ui/filter-menu` and `@envoyos/ui/display-menu` for collection controls. Use `@envoyos/ui/app-label`, `@envoyos/ui/provider-mark`, `@envoyos/ui/view-icon` and `@envoyos/ui/status` for icons and state. Add a working example for each new component or variant. Check [control states](http://localhost:4000/components/surfaces) on pages, cards and overlays. Keep page metadata in a literal object so the index can load without importing demos.

### Screen previews

Choose **Preview** on a [component page](http://localhost:4000/components/button) to isolate that example. Choose **Card** to change the background, then **Dialog** or **Popover** to inspect the examples in an overlay. For a direct link, use `?preview=card`, `?preview=dialog`, `?preview=nested` (a card inside a dialog) or `?preview=popover`. Download the [workspace logo](http://localhost:4000/brand/logo) or browse the [SVG library](http://localhost:4000/foundations/icons).

Run each standalone app in a separate terminal.

| Command                   | Local previews                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm preview:home`       | [Workspace](http://localhost:4001/?preview) and [launcher](http://localhost:4001/?preview=launcher)                                                                 |
| `pnpm preview:home`       | [Sign in](http://localhost:4001/auth?preview), [recovery codes](http://localhost:4001/auth?preview=codes) and [pairing](http://localhost:4001/auth?preview=pairing) |
| `pnpm preview:share`      | [Recipient](http://localhost:4003/?preview), [file](http://localhost:4003/?preview=file) and [upload](http://localhost:4003/?preview=uploading)                     |
| `pnpm preview:console`    | [Overview](http://localhost:4004/?preview) and [runs](http://localhost:4004/runs?preview)                                                                           |
| `pnpm preview:tide`       | [Tide](http://localhost:4005/?preview)                                                                                                                              |
| `pnpm preview:tide-uikit` | [Tide UI kit](http://localhost:4006/)                                                                                                                               |

Home links to the UI kit and Account. The API reference appears under Resources on the deployed workspace. Share opens from a recipient link or its own preview.

On localhost and its subdomains, add `?preview` to the app root. Click the preview pill or press Cmd+. or Ctrl+. to change scenarios and appearance. The choice stays in that tab. Reset reloads the scenario. Exit or `?preview=off` clears it. Real invitation links, share fragments and sign-in callbacks bypass preview. Preview uses sample data and does not start the passkey or upload client.

See the [application lifecycle](applications.md) for query ownership, revocation and upload checkpoints.
