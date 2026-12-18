# Develop with an installed app

Use this workflow to edit Home, Console, Share and an SDK app against real sessions and databases. For mock data without Docker, use [screen previews](README.md#screen-previews).

## Start with Tide

Put the EnvoyOS and Tide repositories side by side. Start Docker on a local Unix socket. From the EnvoyOS root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm dev --app ../tide --full --seed
```

Keep this terminal open. Node watches the EnvoyOS API on your machine. Docker runs Caddy, PostgreSQL, object storage, Vite and installed apps. Start a second terminal for setup commands.

Only pass checkouts you trust. Docker builds and runs their code. The CLI registers each local declaration directly with its required grants. Use the signed installation workflow to test publisher approval, updates and recovery.

- The `--full` flag adds Valkey and local monitoring. Omit it for a lighter stack. Grafana uses http://127.0.0.1:33000, user `admin` and `GRAFANA_PASSWORD` in `.env.dev.apps.local`.
- Omit `--seed` for an empty first visit. Tide creates one fictional account and three drafts when it first creates the owner's profile. Later starts keep your changes.
- Repeat `--app` for another checkout with a different app ID. Run the command with the complete list each time. Omitting an app takes it offline and keeps its database.

## Sign in once

1. The CLI prints HTTPS addresses and copies the public local development CA to `.envoyos/apps-root.crt`. If the browser warns about the certificate, trust this checkout's CA for SSL in your development profile. On macOS, open the certificate in Keychain Access, add it to the login keychain and set its SSL trust. Restart the browser. Remove this trust when you retire the stack. The command never changes system trust.
2. Open Home or Console within 10 minutes of first startup. If setup expired, run `pnpm dev setup` in this checkout. Restarting containers leaves the deadline unchanged.
3. At **Set up workspace** choose the name and logo, create an owner username and password and save the recovery codes offline. Add a passkey later in a supported browser. For private enrollment, `pnpm dev bootstrap` replaces the open window with a 15-minute secret. Reload setup after issuing it.
4. Open Tide from Home. With sample data, open Calendar and check the three drafts in the tray. Reload and check the same account is selected.

Use a dedicated browser profile. Cookies for the same hostname are shared across ports. Keep the regular fixture stack and this installation in separate profiles.

For extension testing, load the printed unpacked directory in a separate Chromium profile. Pair from Tide's **Settings → Devices**, using the full Tide URL including the port. Use a test account. The extension can capture real activity while you browse X. The CLI reads the extension ID from the compiled manifest. No API keys, extension configuration or database scripts are required for the sample workspace.

## Edit and restart

- Save a file imported by `apps/server/src/main.ts`, including Core or a shared package. Node restarts the API directly from source. Watch this terminal for errors. The database and Tide stay up. Retry any request interrupted by a restart.
- Vite watches Home, Console and Share together with the source of the UI, React, React Host, SDK and client packages. It also watches Tide’s `web/src` and `ui/src`. Save a change to update the page at the same HTTPS address.
- Press Ctrl+C and rerun the start command after migration, dependency, manifest, extension, configuration or installed app backend changes. Ctrl+C stops only the EnvoyOS API. To stop the entire stack and start it again, run the following commands.

```sh
pnpm dev:stop --apps
pnpm dev --app ../tide --full
```

Stop before switching off monitoring or Valkey. The app stack has its own checkout-specific project ending in `-apps`. Keep its private `.env.dev.apps.local` with its volumes. The vault key determines app identities and credentials. The ordinary `pnpm dev` and `pnpm dev:stop` commands manage the separate fixture stack.

Use `docker logs <project>-app-tide-1` for the backend and `docker logs <project>-web-tide-1` for Vite. Replace `<project>` with the printed name. For a port conflict, stop the stack and change the relevant port in `.env.dev.apps.local`. The default HTTPS port is the PostgreSQL port plus three.

## App contract

Use the current SDK server starter. The Dockerfile's `build` stage must retain Vite and pnpm, use `/app` as its working directory and provide `dist/app.js` with the named `application` export, `dist/server/Migrate.js`, `dist/server/Main.js` and a Vite site under `web/`. The app must support the private issuer transport. An optional Chromium build belongs at `extension/dist` with a stable public manifest key and a declared extension-origin setting.

Each app uses its declared pool size and separate runtime and migration roles in one PostgreSQL service. The migrator gets its password only for its run. Vite receives no app credentials. App servers use an internal Docker network. External services remain optional and access to them depends on Core's configuration and grants.

## Test real AI with Tide

Use the enrolled owner and a dedicated development key. Start with the sample account, before pairing a browser with real activity. A remote provider receives the inputs you approve and may bill requests. Keep the key in Console's server-side vault. Leave `AI_FIXTURE_ORIGIN` unset for this stack.

1. Open **Console → Applications → Tide → Permissions**. Turn on `intelligence.use`, choose **Review changes** and confirm. Sign in again if Console asks.
2. Under **Intelligence → Providers**, add a connection, enter the key and choose **Test connection**. This checks the provider's model list. A successful test alone does not exercise a generation.
3. In **Profiles**, create and enable a priced profile. Under **Allowed input classes**, select **Confidential**. Both Tide roles require structured output. Drafting also requires text, vision, tools and streaming. Pick a model that supports them. You can assign the same profile to both roles.
4. In **Budgets**, add a small daily limit for Tide before assigning a model. Leave **Notify me instead of blocking overages** off. In **Model access**, select Tide, assign **Drafting** and **Classification** and save each role. For remote models, review and allow external processing for each role.
5. Open **Tide → Settings → AI**. Check both model names, turn on **Enable AI** and enable **Ask tide**. Leave other jobs off if you want to limit background calls.
6. Open **Ask tide → New ask**. Try “Give me two short post ideas about a weekend walk.” Check for an answer and reload to confirm the conversation persists. Check **Console → Intelligence → Usage** for the model, role and charge. Compare it with Tide's **Spend by day**. Edit the Tide budget, select **Pause all matching requests** and try a different prompt. Check that the request is blocked without another provider charge. Resume the budget when ready.

If a role is missing, check the app permission first. If a profile is missing from the picker, check its capabilities and enabled state. If a call fails, check the input class, external processing permission and budget. Check the [AI guide](../intelligence/ai.md) before retrying an unresolved charge.

## Check a complete local session

- Change Home's layout. Open Console and Tide from Home, reload, then check that the layout and session persist.
- In Tide, edit a sample draft, schedule it, reload Calendar and unschedule it. Check that the draft returns to the tray. Scheduling a reminder does not publish a post.
- To test capture, pair the extension as described above. Browse a public post with a test account, choose **Upload now** and check **Settings → Extension** and **Library**. Check the device under **Settings → Devices**, then revoke it and confirm it can no longer upload.
- Stop and restart with the same startup flags. Check that your sign-in still works and the same account and edited draft remain. If you delete the Docker volumes, enroll again and trust the newly generated certificate.

Run the automated suites separately. From the EnvoyOS root, use the following commands with Docker running.

```sh
pnpm check
pnpm test:database
(cd ../tide && pnpm check && pnpm test:database --maxWorkers=2)
(cd ../tide && pnpm --filter @envoyos/tide-extension test)
```

For the platform browser suite, use the [disposable fixture stack](README.md#run-the-server-and-tests) and the [CI browser job](../../.github/workflows/ci.yml). It uses its own owner and loopback model. Keep the real provider key and your app stack's bootstrap secret out of those tests.

### Run the platform browser tests with enrollment

Use a fresh, disposable EnvoyOS checkout with no existing fixture owner or provider settings. The tests enroll a virtual passkey, change settings and exercise recovery. The script stops that checkout's fixture stack on exit. It does not run Tide or call a paid model.

```sh
(
  set -eu
  pnpm install --frozen-lockfile
  pnpm --filter @envoyos/e2e exec playwright install chromium --only-shell
  node apps/e2e/fixtures/ModelReceiver.mjs &
  model=$!
  trap 'kill "$model" || true; pnpm dev:stop' EXIT
  export HTTPS_PORT=22443
  AI_FIXTURE_ORIGIN=http://127.0.0.1:4992 pnpm dev --valkey &
  dev=$!
  for attempt in {1..180}; do
    kill -0 "$dev"
    if curl -kfs --max-time 2 "https://api.os.localhost:$HTTPS_PORT/health/ready" >/dev/null; then break; fi
    sleep 1
  done
  curl -kfsS --max-time 3 "https://api.os.localhost:$HTTPS_PORT/health/ready" >/dev/null
  secret=$(node --conditions=workspace-source scripts/bin.ts dev bootstrap --fixtures)
  test -n "$secret"
  TEST_BOOTSTRAP="$secret" TEST_AI_FIXTURES=true pnpm test:browser
)
```

If enrollment is skipped, check that the fixture installation was unclaimed and that the bootstrap command succeeded. Keep the secret out of logs. The stop command keeps the fixture volumes, so use another fresh checkout for a new enrollment run.
