# EnvoyOS

EnvoyOS is a personal workspace you run on your own domain, for you and the people you invite. Core handles sign-in, permissions, storage, search, AI, workflows, notifications and telemetry. Apps plug into Core, and each runs on its own origin with its own database and the permissions you grant it.

The first-party apps:

- **Home**, at your root domain: your desktop, the command palette and sign-in with a password or passkey at `/auth`.
- **Console**, at `console.<domain>`: apps, access, automations, data, AI, connections, logs and settings.
- **Share**, at `share.<domain>`: the page a recipient opens from a private link.

EnvoyOS is in beta. Breaking changes can land in any release, and a beta targets fresh installs.

## Install

Every release on [GitHub Releases](https://github.com/envoyos/envoyos/releases) carries a signed `install.sh`. Pick a version and use its URL. Beta versions are prereleases, so they never appear under `releases/latest`.

Install only the CLI, on Linux or macOS:

```sh
curl -fsSL https://github.com/envoyos/envoyos/releases/download/v<version>/install.sh | sh
envoyos --help
```

The script verifies the signed checksums, then installs `envoyos` in `~/.local/bin`. See [the CLI](apps/cli/README.md) to connect to an existing workspace.

Install a server on a Linux host with Docker Engine and Compose 2.30 or newer:

```sh
curl -fsSL https://github.com/envoyos/envoyos/releases/download/v<version>/install.sh | sh -s -- --domain example.org
```

First point DNS for the domain and its `api.`, `console.`, `share.` and `mcp.` hosts at the server. The installer checks the host, DNS and ports, creates `~/envoyos`, starts the services and gets certificates. In an interactive terminal it then prints a private owner setup link that lasts 15 minutes. Add `--check` to run only the checks. On a fresh Debian or Ubuntu host, run it as root with `--install-docker` to install Docker first. `--help` lists the other options, such as `--local`, `--external-proxy` and `--recover`.

Each release also carries `dokploy.yaml`, a Compose template for Dokploy. To have an agent plan and run the install, give it [SKILLS.md](SKILLS.md) and a checkout of the release. Keep passwords, the setup link and recovery codes out of chat.

## Preview the apps

Use the Node version in [.node-version](.node-version) and the pnpm version in [package.json](package.json). From the repository root, run `pnpm install --frozen-lockfile`, then one of these. Each preview runs the real screens on sample data and calls no live service.

| App     | Command                | Open                                                  |
| ------- | ---------------------- | ----------------------------------------------------- |
| Home    | `pnpm preview:home`    | [Desktop](http://localhost:4001/?preview=household)   |
| Sign-in | The same process       | [Sign-in](http://localhost:4001/auth?preview=fresh)   |
| Console | `pnpm preview:console` | [Workspace](http://localhost:4004/?preview=household) |
| Share   | `pnpm preview:share`   | [Shared file](http://localhost:4003/?preview=file)    |
| UI kit  | `pnpm preview:uikit`   | [Components](http://localhost:4000/)                  |

Press Ctrl+. or Cmd+. in a preview to switch scenarios and simulate changes.

## Run it locally

Start Docker, then run:

```sh
pnpm dev --valkey
```

This builds the apps, starts PostgreSQL, object storage, Valkey and a local HTTPS edge in Docker, and runs the API in the foreground. It prints the addresses and ports. Open `https://os.localhost:<port>/` within 10 minutes of the first start to set up the owner. The edge uses its own certificate authority, so the browser warns until you trust it.

- `pnpm dev setup` reopens owner setup for another 10 minutes.
- `pnpm dev --app <dir>` installs a local SDK app. Use `--apps` with `dev setup`, `dev bootstrap` and `dev:stop` for that stack.
- `pnpm dev:stop` stops the services and keeps their data.

[Scripts](scripts/README.md#local-stack) explains the flags and ports.

## Where to go next

| Task                                | Start here                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| Change code and send a pull request | [Contributing](CONTRIBUTING.md)                                                    |
| Build an app on EnvoyOS             | [The SDK](packages/sdk/README.md) and [the CLI](apps/cli/README.md)                |
| Run repository commands             | [Scripts](scripts/README.md)                                                       |
| Run the tests                       | [Server tests](apps/server/test/README.md) and [browser tests](apps/e2e/README.md) |
| Report a vulnerability privately    | [Security](SECURITY.md)                                                            |

EnvoyOS uses the [Apache License 2.0](LICENSE).
