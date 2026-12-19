# Run a local workspace

Use the Node and pnpm versions in [package.json](../../package.json) and a local Docker engine with Compose 2.24.4 or newer. From the repository root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Leave the terminal open. Node runs the migrator once, then watches the API and its imported TypeScript modules. Saving a server or Core file restarts the API. Requests can fail briefly during a restart. Ctrl+C stops the watcher and leaves the Docker services running. Run `pnpm dev:stop` to stop the entire fixture stack.

Open the printed Home URL and [enroll the owner](../platform/identity.md#enroll-the-owner). For UI work without a database, skip Docker and [open a preview](#screen-previews). See [checks](ci.md) before submitting changes.

| Command             | Result                                                           |
| ------------------- | ---------------------------------------------------------------- |
| `pnpm dev`          | Start Docker services and watch the API on the host.             |
| `pnpm dev --valkey` | Enable the [shared cache](../platform/workspace.md) with Valkey. |
| `pnpm dev:stop`     | Stop the API and Docker services. Keep the database and objects. |

The first start generates credentials and stable loopback ports in `.env.dev.local`. Keep this file private and retain it with the volumes. PostgreSQL reads its initial password only when creating the database. Changing a password in this file does not rotate it in an existing volume.

The CLI prints the Compose project and ports. It derives the project name from the checkout's absolute path. Separate worktrees get separate networks and volumes. Moving a checkout changes the project name. Stop the old project before moving it and keep its original project name for recovery.

Read the [app bootstrap contract](bootstrap.md) before adding a signed-in screen. For production builds, [measure launch time and idle cost](launch.md) in an isolated installation.

## Run Home and Tide together

Run `pnpm dev --app ../tide --full --seed` for live UI edits with real sign-in and sample drafts. Follow [local app development](local-apps.md) for browser trust and enrollment. Stop this separate stack with `pnpm dev:stop --apps`.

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

The API uses the PostgreSQL port plus four. Set `DEV_API_PORT` in the shell to override it. On macOS, Caddy reaches the loopback listener through `host.docker.internal`. On native Linux, Node listens on the Docker bridge address. Use a local Docker context with a Unix socket and leave `DOCKER_HOST` unset.

Read the conflicting address in the startup error. Run `pnpm dev:stop` in the affected checkout. Change only the conflicting port in `.env.dev.local` to a free high port. Start again. Leave the other process running.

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

The fixture stack builds static sites at startup. Restart the command after frontend, migration, dependency or configuration changes. For live UI updates, use the [app stack](local-apps.md). Caddy listens on the PostgreSQL port plus three. Set `HTTPS_PORT` in the shell to override it. If local DNS needs help, map `ui.os.localhost`, `mcp.os.localhost`, `alpha.os.localhost`, `beta.os.localhost`, `api.os.localhost`, `os.localhost`, `console.os.localhost`, `share.os.localhost` and `storage.os.localhost` to `127.0.0.1`.

Caddy issues local certificates. The CLI leaves system trust unchanged. To inspect a site with curl, copy the public development CA from your checkout's edge container. Use the project name printed by the CLI.

```sh
docker cp "${project}-edge-1:/data/caddy/pki/authorities/local/root.crt" .envoyos/root.crt
curl --cacert .envoyos/root.crt "https://api.os.localhost:${port}/openapi.json"
```

Alpha calls the central API at `/alpha/example`. Beta opts into a same-origin proxy at `/api/example`. Caddy rewrites it to `/beta/example`. The server checks the host and browser origin against the enabled app's prefix. Use `DISABLED=beta pnpm dev` to remove Beta and its API. Run `pnpm dev` again to restore it.

Scalar runs at `/docs` on the API host when developer tools or fixtures are on. Otherwise `/docs` and `/openapi.json` answer 404. Follow [identity setup](../platform/identity.md) to sign in. Owner routes require a system session. Public liveness and readiness probes expose only `ok`. The server defaults to 64 concurrent requests and a 64 KiB JSON body limit. UI preference writes allow 256 KiB of UTF-8 JSON values and 1 KiB for the request envelope. See [request settings](../operations/request-settings.md) for per-client limits, trusted proxies and separate webhook, MCP and installed app budgets.

## Run the server and tests

For the standalone API, set `DATABASE_URL` for the runtime role on a migrated database. Run `pnpm build` then `pnpm start`. Defaults are `BIND=127.0.0.1`, `PORT=8080`, `DOMAIN=os.localhost`, `HTTPS_PORT=443`, `ROLE=all`, `REVISION=development` and `FIXTURES=false`. Set the HTTP Host to the configured API host. SIGTERM stops admission and allows five seconds for active requests.

Run `pnpm test:unit`, `pnpm test:integration` or `pnpm test:http` for a server suite. Run `pnpm test` for the Docker-free suites. Run `pnpm test:database` for disposable PostgreSQL tests. To run Chromium, install it once with `pnpm --filter @envoyos/e2e exec playwright install chromium --only-shell`, then run `pnpm dev` in one terminal and `pnpm test:browser` in another. The tests accept the local certificate and expect both fixture apps. The full enrollment test requires a disposable installation and the private `TEST_BOOTSTRAP` value. Use the [CI setup](../../.github/workflows/ci.yml) to include it. Failure traces stay under `research/scratchpad/playwright`.

## Local connected accounts

`pnpm dev` adds a random `DEV_VAULT_KEY` to the private `.env.dev.local` file without replacing existing passwords. The development server uses it only with fixtures enabled. Keep this file with the local volumes. Losing it makes saved local credentials unreadable. Set optional provider configuration in `.env.dev.local`, then rerun `pnpm dev`. See [connected accounts](../connections/integrations.md).

## Inspect local telemetry

With `--telemetry` or `--full`, Core samples CPU usage, free memory and free space on the root disk from the computer running the dev server. Console and Grafana get the readings through the local collector and Prometheus. Allow about 30 seconds for the first reading. Docker Desktop's Linux VM and the API process have separate resource usage.

Run `pnpm dev --telemetry` for the private monitoring stack. Use `pnpm dev --full` to include Valkey too. Open Grafana at http://127.0.0.1:33000 as admin using the generated `GRAFANA_PASSWORD` in `.env.dev.local`. Keep that file private. Stop the stack with `pnpm dev:stop` before switching back to `pnpm dev`.

Set [request and logging](../operations/request-settings.md) and [execution](../operations/execution-settings.md) overrides in `.env.dev.local`, then rerun `pnpm dev`. Compose forwards [listed server settings](../../infrastructure/providers.yaml) to the API. Shell variables take precedence over the file. The telemetry stack assigns loopback ports for the host API to reach the collector, Prometheus, Loki and Tempo. Development uses Telegram polling even when a webhook secret is present. Leave external destinations unset for local work. See [monitoring](../operations/monitoring.md), [error reporting](../operations/errors.md) and [trace inspection](../operations/tracing.md).

## Application development

For a standalone PostgreSQL app, follow the [Notes guide](standalone.md).

Read the [application guide](applications.md) for ownership, capability declarations and runtime boundaries. Host releases and application releases are independent.

Each router owns one React runtime per principal, app and grant revision. Share a query between its loader and component, then discard the runtime on revocation. Use separate upload checkpoint slots for concurrent files. Preferences belong to the current origin.

## Terminal

Set `OS_DOMAIN` to your installation hostname. Set `HTTPS_PORT` if you use a port other than 443. Run `pnpm envoyos doctor`, then `pnpm envoyos login`. On Home, open `/auth`, choose **More options** and **Pair a device**, then verify with your owner password or passkey. Check the code and requested permissions before approving. If verification expires, verify again and review the same code. The OS credential store holds the read-only token for up to 30 days.

Use `apps list`, `apps inspect <id>`, `jobs list`, `machines`, `backup status` and `logs --follow` after `pnpm envoyos`. Add `--json` for scripts. Clients, invites, shares and bindings support list and revoke by ID. Confirm changes in the browser. Logout revokes the current device. Run migrations separately with the privileged operator profile.

## UI catalog

Run `pnpm --filter @envoyos/uikit dev` and open [the catalog](http://localhost:4000). Search by page name. The footer switches between light, dark and system appearance. The choice persists in this origin's local storage.

Import components by entry point, such as `@envoyos/ui/button`. For Tailwind apps, follow the plugin and source setup in `apps/uikit/vite.config.ts` and `apps/uikit/src/styles.css`. Set light tokens in `packages/ui/styles/index.css` and dark overrides in `dark.css`. Keep the swatches in `pages/foundations/colors.tsx` in sync.

Add catalog pages under `apps/uikit/src/pages/<section>/`. Each exports page metadata and a default component. Keep application-specific screens in their own apps. The catalog contains shared components. Each app owns its preview scenarios. Home, Auth, Share and generated system apps use the same tokens and components through `@envoyos/ui/system.css`. This entry scans all shared controls. Use `@envoyos/ui/filter-menu` and `@envoyos/ui/display-menu` for collection controls. Use `@envoyos/react-host/AppLabel`, `@envoyos/ui/provider-mark`, `@envoyos/ui/view-icon` and `@envoyos/ui/status` for icons and state. Add a working example for each new component or variant. Check [control states](http://localhost:4000/components/surfaces) on pages, cards and overlays. Keep page metadata in a literal object so the index can load without importing demos.

### Screen previews

Choose **Preview** on a [component page](http://localhost:4000/components/button) to isolate that example. Choose **Card** to change the background, then **Dialog** or **Popover** to inspect the examples in an overlay. For a direct link, use `?preview=card`, `?preview=dialog`, `?preview=nested` (a card inside a dialog) or `?preview=popover`. Download the [workspace logo](http://localhost:4000/brand/logo) or browse the [SVG library](http://localhost:4000/foundations/icons).

Run each standalone app in a separate terminal.

| Command                | Local previews                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm preview:home`    | [Workspace](http://localhost:4001/?preview) and [launcher](http://localhost:4001/?preview=launcher)                                                                 |
| `pnpm preview:home`    | [Sign in](http://localhost:4001/auth?preview), [recovery codes](http://localhost:4001/auth?preview=codes) and [pairing](http://localhost:4001/auth?preview=pairing) |
| `pnpm preview:share`   | [Recipient](http://localhost:4003/?preview), [file](http://localhost:4003/?preview=file) and [upload](http://localhost:4003/?preview=uploading)                     |
| `pnpm preview:console` | [Overview](http://localhost:4004/?preview) and [runs](http://localhost:4004/runs?preview)                                                                           |

Home links to the UI kit and Account. The API reference appears under Resources on the deployed workspace. Share opens from a recipient link or its own preview.

On localhost and its subdomains, add `?preview` to the app root. Click the preview pill or press Cmd+. or Ctrl+. to change scenarios and appearance. The choice stays in that tab. Reset reloads the scenario. Exit or `?preview=off` clears it. Real invitation links, share fragments and sign-in callbacks bypass preview. Preview uses sample data and does not start the passkey or upload client.

Open [Tools](http://localhost:4004/integrations?preview) and choose **Import OpenAPI → Use example** to try account setup, app access and approvals. Choose **Use OAuth example** to review scopes, simulate sign-in, grant access and reconnect from **Accounts**. Preview keeps changes in the tab. Use dummy credentials. It checks imported request fields and release signatures locally. Provider responses, OAuth, background jobs and publishing are simulated. A reload resets the records.

After changing built-in operations, refresh Console's public catalog with `pnpm test:integration /Providers.test.ts -t "keeps Console" -u`. Review the snapshot diff. The integration test checks names, destinations, permissions and schemas against Core.

See the [application lifecycle](applications.md) for query ownership, revocation and upload checkpoints.
