# EnvoyOS CLI

Use `envoyos` to manage a host, inspect a remote workspace or pair a worker. From source, use `pnpm envoyos` at the repository root. Run `envoyos --help` to see commands and `envoyos --completions zsh` for shell completions. A shell alias such as `alias pos=envoyos` works too.

## Create an independent application

Use Node 26.15.0, pnpm 12.29.0 and, for server apps, Docker Compose v2. Until the public packages ship, point the @envoyos scope at a registry containing the five matching archives. The CLI embeds the starter files.

```sh
envoyos create app notes --preview
envoyos create app notes "My notes"
cd notes
pnpm install
pnpm dev
```

Open http://127.0.0.1:5173. The API runs at http://127.0.0.1:4100 and applies migrations on startup. The unauthenticated starter is for local development only. Keep it on loopback. Use a dedicated development database if you export DATABASE_URL. Otherwise Compose starts PostgreSQL with its own password, port and volume. Run `pnpm dev:stop` to stop PostgreSQL. Only use `pnpm dev:reset` to delete this application's local volume.

Choose `--interactive` for prompts. The default `--system` includes the shared UI kit. Use `--custom` for plain React controls or `--headless` for just the API. Choose `--profile data` (the default) for Notes or `--profile background` to add a cleanup job and outbox. Use `--profile static` for a public word counter with no server or database. Static tools require a browser UI. The generator refuses occupied directories.

Use `--lockfile` to resolve dependencies during generation with your configured registry. Commit the lockfile with your application. Run `pnpm check` to validate the source and tests, then `envoyos app build` to compile and inspect the output. Run `envoyos app release --dry-run` in a trusted application directory. It executes the project's check and build scripts and loads its compiled manifest. It never uploads artifacts.

Use the [app installation guide](../../docs/operations/applications.md) to sign releases, review permissions, provision isolated PostgreSQL databases and update managed Compose or manual deployments.

## Connect a terminal

Use an unlocked macOS login keychain or Linux Secret Service with `secret-tool`. Approve the login at the Home address printed in your terminal.

```sh
envoyos context add home https://example.org
envoyos login --context home
envoyos apps list --context home --json
envoyos remote doctor
envoyos logs --follow
```

Use the full Home origin for a context, such as `https://home.example.org`. For environment-based access, set `OS_DOMAIN=example.org` and `OS_HOME_SUBDOMAIN=home` when Home lives on that subdomain. The API stays at `api.example.org`.

Adding a context selects it. Use `context list` and `context use home` to switch. Run `envoyos logout` before removing a context. It removes the local credential even when the server already revoked the terminal. Removing the name leaves the credential in the keychain.

Use `jobs list`, `traces list`, `storage usage` and `ai --help` to investigate activity. Revocation commands give you a link to confirm in the browser. Use [worker pairing](../worker/README.md) to authorize a machine separately.

## Operate the host

Follow the [installation guide](../../docs/operations/installation.md). Run `envoyos app list` inside the installation directory to inspect local apps. Use `envoyos operator --help` there for privileged server commands. These commands need local Docker access.
