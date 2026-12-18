# EnvoyOS

Run a private workspace on your own domain. Home lists the apps you enable. Sign in with a password or passkey at `/auth`, manage access and services in Console, and send private links through Share.

Home serves sign-in at `/auth`. Console and Share run on separate hosts. Start with these three sites and add independent applications when you need them. Each application has its own image, origin, database and permissions.

## Try it before installing

1. [Open the previews](#preview-the-apps) to explore the launcher, owner enrollment and a sample share. Preview changes stay local.
2. [Start a disposable workspace](docs/development/README.md) to try passkeys, storage and recovery over local HTTPS. In Console, open **Overview → Setup checklist** to check providers and backups.
3. [Build Notes](docs/development/standalone.md) to try the application SDK. You can run the editor locally before granting it access to an installation.

## Install

- **With an agent** — Give your agent [SKILLS.md](SKILLS.md) and this checkout. Keep passkeys, enrollment secrets and recovery codes private.
- **On Dokploy** — Use the [Compose template](docs/operations/dokploy.md) from a release that includes it.
- **On a VPS or Linux PC** — [Install with curl](docs/operations/quick-install.md) from a release that includes server setup. Use protected setup on a public host.
- **From source** — Follow the [source build](SKILLS.md#build-from-source) for an unpublished revision or a custom host.

The example below installs `v0.1.0-beta.1`. Check [GitHub Releases](https://github.com/envoyos/envoyos/releases) for published builds. See [publishing](docs/operations/publishing.md) for the release process.

## Install the CLI

Use the [verified installer](docs/operations/publishing.md#verify-the-first-download) for Linux or macOS. If you trust GitHub to deliver the installer, install the beta with

```sh
curl -fsSL https://github.com/envoyos/envoyos/releases/download/v0.1.0-beta.1/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
envoyos --help
```

From the first stable release, use `brew install envoy1084/tap/envoyos` or replace `download/v0.1.0-beta.1` with `latest/download` in the URL. See [terminal access](apps/cli/README.md) to connect to an existing workspace.

## Preview the apps

Install Node.js 26.15.0 and pnpm 12.29.0. From the repository root, run `pnpm install --frozen-lockfile`. Pick one command and open its URL. These previews use sample records.

| Site            | Command                | URL                                                    |
| --------------- | ---------------------- | ------------------------------------------------------ |
| Home            | `pnpm preview:home`    | [Launcher](http://localhost:4001/?preview=home)        |
| Auth            | Same Home process      | [Enrollment](http://localhost:4001/auth?preview=setup) |
| Share           | `pnpm preview:share`   | [Shared file](http://localhost:4003/?preview=file)     |
| Console         | `pnpm preview:console` | [Workspace](http://localhost:4004/?preview=workspace)  |
| Platform UI kit | `pnpm preview:uikit`   | [Components](http://localhost:4000/)                   |

For a local installation with PostgreSQL and object storage, start Docker and follow [local development](docs/development/README.md). Keep `pnpm dev` open to restart the API on source edits. Run `pnpm dev:stop` in another terminal to stop the services and keep their volumes. To [develop with Tide](docs/development/local-apps.md), run `pnpm dev --app ../tide --full --seed`.

## Find your way around

| Task                                   | Start here                                               |
| -------------------------------------- | -------------------------------------------------------- |
| Run, update or recover an installation | [Documentation](docs/README.md)                          |
| Add an app                             | [Application contract](docs/development/applications.md) |
| Configure AI                           | [Providers and budgets](docs/intelligence/ai.md)         |
| Change code or documentation           | [Contributing](CONTRIBUTING.md)                          |
| Report a vulnerability privately       | [Security](SECURITY.md)                                  |

EnvoyOS uses the [Apache License 2.0](LICENSE).
