# Browser tests

`@envoyos/e2e` holds the Playwright journeys that need a real browser: sign-in and sessions, routing through the HTTPS edge, Console, Home and Share in preview, the cross-app journey and the UI kit catalog. For endpoint decoding or response policy alone, use the [server tests](../server/test/README.md).

The suite changes credentials and claims the owner. Run it only against a disposable development stack, never a personal installation.

## Run it as CI does

Install Chromium once:

```sh
pnpm --filter @envoyos/e2e exec playwright install chromium
```

Start a fresh stack with the loopback model receiver in one terminal:

```sh
node apps/e2e/fixtures/ModelReceiver.mjs &
RATE_LIMIT_SECURITY_RPM=300 RATE_LIMIT_WRITE_RPM=600 AI_FIXTURE_ORIGIN=http://127.0.0.1:4992 PROVIDER_FIXTURE_ORIGIN=http://127.0.0.1:4992 pnpm dev --valkey
```

The higher limits are for the identity journeys, which sign in more than 30 times and write more than 120 times within a minute.

When the stack prints that it is ready, run the suite in another terminal:

```sh
export TEST_BOOTSTRAP="$(node --conditions=workspace-source scripts/bin.ts dev bootstrap)"
TEST_AI_FIXTURES=true TEST_TOOL_FIXTURES=true pnpm test:browser
```

The stack accepts one owner enrollment, so the identity journeys need a stack with fresh volumes each time. [ci.yml](../../.github/workflows/ci.yml) shows the full sequence, including the `/etc/hosts` names it adds. CI splits the `identity` and `system` projects across two stacks with `--shard`.

Pass a file or a Playwright filter to run less:

```sh
pnpm test:browser Routing.spec.ts
pnpm test:browser ConsoleRuns.spec.ts -g "reconciling run"
```

## Projects

| Project    | Files                                      | Needs                                                              |
| ---------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `identity` | [Identity.spec.ts](specs/Identity.spec.ts) | A fresh stack and `TEST_BOOTSTRAP`. Skipped without it.            |
| `system`   | Every other spec                           | A running stack. The preview specs open the edge's preview builds. |
| `kit`      | [UiKit.spec.ts](specs/UiKit.spec.ts)       | Nothing. It starts its own catalog server on port 4167.            |

`pnpm test:browser --project kit` runs the catalog checks alone. In a checkout that has never run `pnpm dev`, set any `HTTPS_PORT`, as CI does, because the settings still need a port.

[CrossApp.spec.ts](specs/CrossApp.spec.ts) needs the linked-apps stack instead. See [fixtures/linked](../../fixtures/linked/README.md).

## Settings

[Environment.ts](fixtures/Environment.ts) reads these once when Playwright loads:

| Variable             | Effect                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `HTTPS_PORT`         | The edge port. Without it the suite reads `PG_PORT` from `.env.dev.local` and adds 3.                            |
| `TEST_BOOTSTRAP`     | The one-use enrollment secret for the identity journeys.                                                         |
| `TEST_AI_FIXTURES`   | Run the journeys that need the loopback model.                                                                   |
| `TEST_TOOL_FIXTURES` | Run the journeys that import tools from the loopback API.                                                        |
| `TEST_LINKED_APPS`   | The stack runs the linked fixtures. The port comes from `.env.dev.apps.local`.                                   |
| `TEST_PREVIEW_DEV`   | Open previews on the Vite dev servers (`pnpm preview:console` and the others), so a fix shows without a rebuild. |
| `TEST_A11Y_PATHS`    | Comma-separated Console paths for the accessibility scan. Empty scans every page.                                |
| `CI`                 | Fail on focused tests and start every server fresh.                                                              |

## Write a test

- Use `policyTest` from [Policy.ts](fixtures/Policy.ts) for a journey. It fails the test when a page reports a Content-Security-Policy violation. `policyViolations.allow(pattern, reason)` permits one the test causes on purpose.
- Use `previewTest` from [Isolation.ts](fixtures/Isolation.ts) for a `?preview` screen. It adds the policy check, blocks service workers and fails the test if the preview sent a live request. Any fetch, XHR, EventSource, beacon, WebSocket, non-GET request, request to another origin or request to a Core API path counts as live, even if `page.route` answers it. If a test needs one, call `liveRequests.allow(url, reason)`.
- Open sites through `origins` and `previewOrigins` in [Origins.ts](fixtures/Origins.ts).

Failed tests keep a trace in `apps/e2e/test-results`. Traces can hold session details, so keep them local.

## Performance harness

[perf](perf) drives a disposable `eosperf<N>` stack that [scripts/perf/stack.sh](../../scripts/perf/stack.sh) creates. Set `PERF_PROJECT` to its name, then run `pnpm perf:launch` or one of the other scripts in `perf/`. They write their results to `research/scratchpad/perf/<project>` unless `PERF_DIR` says otherwise.
