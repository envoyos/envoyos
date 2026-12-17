# Develop with an installed app

Use this workflow to edit Home, Console, Share and an SDK app against real sessions and databases. For mock data without Docker, use [screen previews](README.md#screen-previews).

## Start with Tide

Put the EnvoyOS and Tide repositories side by side. Start Docker on a local Unix socket. From the EnvoyOS root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm dev --app ../tide --full --seed
```

Only pass checkouts you trust. Docker builds and runs their code. The CLI registers each local declaration directly with its required grants. Use the signed installation workflow to test publisher approval, updates and recovery.

- Omit `--full` for a lighter stack. It adds Valkey and local monitoring. Grafana uses http://127.0.0.1:33000, user `admin` and `GRAFANA_PASSWORD` in `.env.dev.apps.local`.
- Omit `--seed` for an empty first visit. Tide creates one fictional account and three drafts when it first creates the owner's profile. Later starts keep your changes.
- Repeat `--app` for another checkout with a different app ID. Run the command with the complete list each time. Omitting an app takes it offline and keeps its database.

## Sign in once

1. The CLI prints HTTPS addresses and copies the public local development CA to `.envoyos/apps-root.crt`. If the browser warns about the certificate, trust this checkout's CA for SSL in your development profile. On macOS, open the certificate in Keychain Access, add it to the login keychain and set its SSL trust. Restart the browser. Remove this trust when you retire the stack. The command never changes system trust.
2. In a private terminal at the EnvoyOS root, run `pnpm dev bootstrap`. The secret expires in 15 minutes. Issuing another replaces it.
3. Open the printed Home address with `/auth` appended. Choose **More options**, then **Set up or recover access**. Enter the secret, enroll your passkey and save your recovery codes.
4. Open Tide from Home. With sample data, open Calendar and check the three drafts in the tray. Reload and check the same account is selected.

Use a dedicated browser profile. Cookies for the same hostname are shared across ports. Keep the regular fixture stack and this installation in separate profiles.

For extension testing, load the printed unpacked directory in a separate Chromium profile. Pair from Tide's **Settings → Devices**, using the full Tide URL including the port. Use a test account. The extension can capture real activity while you browse X. The CLI reads the extension ID from the compiled manifest. No API keys, extension configuration or database scripts are required for the sample workspace.

## Edit and restart

Change a component or stylesheet under `apps/home/src`, `apps/console/src`, `apps/share/src`, `packages/ui/src`, `packages/ui/styles`, or Tide's `web/src` and `ui/src`. Vite runs inside Docker behind the same HTTPS hosts. Keep the stack running while editing. Rerun the start command for server, migration, dependency, manifest, extension or build configuration changes.

```sh
pnpm dev:stop --apps
pnpm dev --app ../tide --full
```

Stop before switching off monitoring or Valkey. The app stack has its own checkout-specific project ending in `-apps`. Keep its private `.env.dev.apps.local` with its volumes. The vault key determines app identities and credentials. The ordinary `pnpm dev` and `pnpm dev:stop` commands manage the separate fixture stack.

Use `docker logs <project>-app-tide-1` for the backend and `docker logs <project>-web-tide-1` for Vite. Replace `<project>` with the printed name. For a port conflict, stop the stack and change the relevant port in `.env.dev.apps.local`. The default HTTPS port is the PostgreSQL port plus three.

## App contract

Use the current SDK server starter. The Dockerfile's `build` stage must retain Vite and pnpm, use `/app` as its working directory and provide `dist/app.js` with the named `application` export, `dist/server/Migrate.js`, `dist/server/Main.js` and a Vite site under `web/`. The app must support the private issuer transport. An optional Chromium build belongs at `extension/dist` with a stable public manifest key and a declared extension-origin setting.

Each app uses its declared pool size and separate runtime and migration roles in one PostgreSQL service. The migrator gets its password only for its run. Vite receives no app credentials. App servers use an internal Docker network. External services remain optional and access to them depends on Core's configuration and grants.
