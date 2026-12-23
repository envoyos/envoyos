# Workspace scripts

`@envoyos/scripts` holds the repository's own tooling: the local development stack, the web build and its budgets, the checks CI runs and the release pipeline. It is private and never ships. Run every command from the repository root.

[bin.ts](bin.ts) is the workspace CLI. Most root `package.json` scripts call one of its subcommands:

| Command                                              | Subcommand                | What it does                                                                                                 |
| ---------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`, `pnpm dev:stop`                          | `dev`                     | Start or stop this checkout's local stack. See below.                                                        |
| `pnpm check`                                         | `check`                   | Run the release, format, lint, type, API, import, convention, stack, manifest schema and test checks at once |
| `pnpm api`                                           | `api`                     | Write the public declaration reports of the published packages                                               |
| `pnpm circular`                                      | `circular`, `kit-sources` | Check import boundaries ([Imports.ts](Imports.ts)) and the kit's Tailwind sources                            |
| `pnpm kit:sources`                                   | `kit-sources`             | Rewrite each app's Tailwind sources for the kit ([KitSources.ts](web/KitSources.ts))                         |
| `pnpm conventions`                                   | `conventions`             | Count AGENTS.md conventions that lint cannot see                                                             |
| `pnpm topology`, `pnpm topology:check`               | `topology`                | Write or check the Compose stacks generated from [Services.ts](topology/Services.ts)                         |
| `pnpm manifest:schema`, `pnpm manifest:schema:check` | `manifest-schema`         | Write or check `packages/sdk/manifest.schema.json`                                                           |
| `pnpm build:fixtures`                                | `build-fixtures`          | Build the [routing fixtures](../fixtures/apps) and bundle the [linked fixtures](../fixtures/linked)          |
| `pnpm db:migrate`, `db:status`, `db:check`           | `database`                | Run or inspect the Core migrations                                                                           |
| `pnpm db:baseline`                                   | `baseline`                | Squash the migrations into one baseline and prove it builds the same schema                                  |
| `pnpm storage`                                       | `storage`                 | Object storage reconciliation and relocation                                                                 |
| `pnpm identity:bootstrap`                            | `bootstrap`               | Issue a one-use owner enrollment secret, valid for 15 minutes                                                |

Run `node --conditions=workspace-source scripts/bin.ts <subcommand> --help` for the flags.

## Local stack

```sh
pnpm dev --valkey
pnpm dev setup
pnpm dev:stop
```

`pnpm dev` builds the fixtures and the web apps, starts PostgreSQL, SeaweedFS object storage and the Caddy edge in Docker, then runs the API in the foreground and restarts it on source edits. Ctrl+C stops the API. `pnpm dev:stop` stops the containers and keeps their volumes. Open `https://os.localhost:<port>/` within 10 minutes of the first start to claim the owner. `pnpm dev setup` reopens that window, and `pnpm dev bootstrap` prints a one-time enrollment secret instead.

| Flag          | Effect                                                                 |
| ------------- | ---------------------------------------------------------------------- |
| `--valkey`    | Also start Valkey.                                                     |
| `--app <dir>` | Install a local SDK app from its checkout. Repeat for each app.        |
| `--link-all`  | Grant every use one `--app` declares of another. Needs two apps.       |
| `--seed`      | Ask the installed apps to create examples on first use. Needs `--app`. |

The first run writes the ports and development credentials to `.env.dev.local`. The edge listens on `PG_PORT + 3` and the API on `PG_PORT + 4`. Set `HTTPS_PORT` or `DEV_API_PORT` to override them. The Compose project is named after the checkout path, so two worktrees never share containers.

A stack started with `--app` is a second project, with its settings in `.env.dev.apps.local`. Pass `--apps` to `dev setup`, `dev bootstrap` and `dev:stop` to reach it. It serves Home, Console and Share from Vite dev servers and builds only the UI kit. [Command.ts](dev/Command.ts) is the entry point.

## Web build

[Build.ts](web/Build.ts) builds Home, Console, Share and the UI kit and checks each landing page against its budget. `pnpm build` runs it last. [System.ts](web/System.ts) holds the limits: gzip bytes, file count and request waves for each landing.

| Variable        | Effect                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------- |
| `WEB_APPS`      | Build only these apps, for example `console,home`.                                           |
| `WEB_PREVIEW=1` | Also ship each app's `?preview` bundle. Release builds leave it out. `pnpm dev` includes it. |
| `WEB_EXPLAIN=1` | Print each landing's largest packages and modules in estimated compressed bytes.             |

```sh
WEB_APPS=home WEB_EXPLAIN=1 node --conditions=workspace-source scripts/web/Build.ts
```

A failed budget fails `pnpm build`. `pnpm dev` prints the failures and goes on. [Render.ts](web/Render.ts) writes the edge's documents and Caddyfile when the web container starts.

## Other folders

- [distribution](distribution): release bundling, signing and publishing. `pnpm release:check` checks the release metadata, and `pnpm release:version` applies the changesets and writes `release.json`. [Bundle.ts](distribution/Bundle.ts) writes the development CLI to `scripts/dist/envoyos.mjs` during `pnpm build`. The release workflow in [release.yml](../.github/workflows/release.yml) runs the rest.
- [ci](ci): `check`, `conventions` and the CI time budget.
- [lint](lint): the local oxlint plugin that `.oxlintrc.json` loads.
- [perf](perf): the disposable `eosperf<N>` stack and the idle report (`pnpm perf:idle <dir>`). The browser half lives in [apps/e2e/perf](../apps/e2e/perf).
- [catalog](catalog): Tide's signed catalog release, which the host tests read.

## Test

```sh
pnpm exec vitest run --project scripts
```

The `scripts` project runs [test](test), plus the unit tests in `apps/e2e` and `apps/uikit`. The `.sh` files in `test` rehearse the installer, the release and recovery. The CI and release workflows run them.
