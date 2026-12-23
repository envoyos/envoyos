# EnvoyOS CLI

`envoyos` installs and runs an EnvoyOS host, inspects a remote workspace from your terminal, pairs worker machines, and creates, builds and releases independent apps. Run `envoyos --help` for every command and `envoyos <command> --help` for its flags.

## Install

The CLI ships with each [GitHub release](https://github.com/envoyos/envoyos/releases), not on npm. It runs on Linux and macOS, on arm64 or amd64. The installer checks the release signature and puts `envoyos` in `~/.local/bin`. Replace the version with the release you want:

```sh
curl -fsSL https://github.com/envoyos/envoyos/releases/download/v0.1.0-beta.1/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
envoyos --help
```

`envoyos upgrade` replaces it with the latest stable CLI. `envoyos --completions zsh` prints shell completions for zsh, and also for bash, fish and PowerShell.

From a checkout of this repository, run `pnpm envoyos <command>` at the root instead.

## Connect to a workspace

The CLI keeps its credential in the macOS login keychain or, on Linux, the Secret Service through `secret-tool`. Unlock it first.

```sh
envoyos context add home https://home.example.org
envoyos login
envoyos whoami
envoyos apps list --json
envoyos logs --follow
```

`context add` saves a Home origin and selects it. `login` prints a code: open the Home address it names, choose Pair a device and enter the code within 10 minutes. The paired terminal can inspect the workspace. It cannot change it. Commands that revoke a client, binding, invite or share print the Console page that does it.

- `context list` shows the saved workspaces, `context use <name>` switches, and `--context <name>` picks one for a single command.
- `OS_DOMAIN=example.org` points commands at `https://example.org` in place of the active context. Add `OS_HOME_SUBDOMAIN=home` when Home lives on `home.example.org`. An explicit `--context` still wins.
- Run `envoyos logout` before `context remove`. Logout deletes the local credential even when the server has already revoked it. Removing a context leaves its credential in the keychain.
- Contexts live in `~/.config/envoyos/contexts.json`, or `$XDG_CONFIG_HOME/envoyos/contexts.json` when that is set. The file carries a format version since beta.3. Delete an older file and add your contexts again.

## Command groups

Remote inspection, for a paired terminal:

- `apps`, `jobs`, `machines`, `storage`, `workflows`, `connections`, `access`, `infra` and `remote doctor` describe the workspace.
- `logs`, `traces`, `metrics`, `telemetry`, `ai`, `agents` and `mcp` read its activity. Most take `--json` for scripts.
- `clients`, `bindings`, `invites` and `shares` list grants and link to the Console page that revokes one.

Host operation, run on the host in its installation directory. These need local Docker access:

- `install` sets up and deploys a fresh signed installation. `init`, `config`, `deploy` and `setup` cover the same steps one at a time.
- `start`, `stop`, `restart`, `doctor` and `bootstrap`, which issues an owner enrollment secret.
- `update`, `rollback`, `backup`, `restore`, `volumes` and `unlock`.
- `archive`, `kit`, `recover`, `recover-points`, `recover-browser`, `recover-owner` and `kit-tar` for off-site backups and disaster recovery.
- `app install`, `app update`, `app enable`, `app disable`, `app remove`, `app purge` and `app list` manage the host's apps. Review a release with `--plan`, then confirm with `--apply <approval> --publisher <fingerprint>`.
- `operator` runs privileged commands inside the local server. `service` processes Console requests and watches the update channel.

Workers and wallpapers:

- `worker pair`, `worker status` and `worker start` run this machine as a worker. See [worker pairing](../worker/README.md).
- `wallpaper` creates, previews, validates and packs a portable wallpaper.

## Create an app

Use Node 26.15.0 and pnpm 12.29.0. A data app also needs Docker Compose v2.

```sh
envoyos create app notes --preview
envoyos create app notes "My notes"
cd notes
pnpm install
pnpm dev
```

`--preview` lists the files without writing them. The generator refuses a directory that already exists.

- `--profile data`, the default, makes a Notes app with an API and PostgreSQL. `--profile background` adds a cleanup job and an outbox. `--profile static` makes a browser-only word counter with no server.
- `--system`, the default, uses [@envoyos/ui](../../packages/ui/README.md). `--custom` uses plain React. `--headless` makes only the API.
- `--example provides|uses|subscribes` adds a cross-app example to a background app. `--interactive` prompts for the choices. `--lockfile` resolves a pnpm lockfile during generation.

`pnpm dev` serves the app at http://127.0.0.1:5173 and its API at http://127.0.0.1:4100. The API applies migrations on start. Its local server trusts every loopback caller, so keep it off the network. `pnpm dev:stop` stops PostgreSQL. `pnpm dev:reset` also deletes the app's local volume.

## Build and release an app

Run these inside the app's directory:

- `pnpm check` runs the build, the type check and the tests. `envoyos app build` compiles the app and validates its outputs.
- `envoyos app keygen <file>` makes a publisher key. Keep the file outside the app directory.
- `envoyos app release --dry-run` checks the release inputs without pushing or publishing. Without `--dry-run`, it pushes the image, pins its digest, signs the release and publishes it to GitHub. It derives the schema range from the app's migrations.
- `envoyos app contract <app> --from <release.json>` generates typed schemas and a client for another app's operations.

Releases signed before beta.3 no longer verify. Sign them again with `envoyos app release`.

## Develop the CLI

The source is in [src](src). [Main.ts](src/Main.ts) is the entry point and [starter](src/starter) holds the templates `create app` writes. Run the tests with:

```sh
pnpm vitest run --project cli apps/cli
```
