# Personal OS

Run a private workspace on your own domain. Home lists the apps you enable. Sign in with a passkey at `/auth`, manage access and services in Console, and send private links through Share.

[Tide](modules/tide/README.md) is the first optional app. It helps you organize posts and replies on X. Enable it at installation or add it later. You can connect AI providers and set budgets in Console when you need them.

## Install

- **With an agent** — Give your agent [SKILLS.md](SKILLS.md) and this checkout. Keep passkeys, enrollment secrets and recovery codes private.
- **On a VPS** — Follow the [installation guide](docs/operations/installation.md) if a signed release is available. Verify the publisher key independently.
- **From source** — Follow the [source build](SKILLS.md#build-from-source) for an unpublished revision or a custom host.

The first planned release is `v0.0.1-beta.1`. Check [GitHub Releases](https://github.com/envoy1084/personal-os/releases) for published builds. See [publishing](docs/operations/publishing.md) for the release process.

## Install the CLI

Use the [verified installer](docs/operations/publishing.md#verify-the-first-download) for Linux or macOS. If you trust GitHub to deliver the installer, the first beta will also be available with

```sh
curl -fsSL https://github.com/envoy1084/personal-os/releases/download/v0.0.1-beta.1/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
personal-os --help
```

From the first stable release, use `brew install envoy1084/tap/personal-os` or replace `download/v0.0.1-beta.1` with `latest/download` in the URL. See [terminal access](apps/cli/README.md) to connect to an existing workspace.

## Preview the apps

Install Node.js 26.15.0 and pnpm 12.29.0. From the repository root, run `pnpm install --frozen-lockfile`. Pick one command and open its URL. These previews use sample records.

| Site            | Command                   | URL                                                    |
| --------------- | ------------------------- | ------------------------------------------------------ |
| Home            | `pnpm preview:home`       | [Launcher](http://localhost:4001/?preview=home)        |
| Auth            | Same Home process         | [Enrollment](http://localhost:4001/auth?preview=setup) |
| Share           | `pnpm preview:share`      | [Shared file](http://localhost:4003/?preview=file)     |
| Console         | `pnpm preview:console`    | [Workspace](http://localhost:4004/?preview=workspace)  |
| Tide            | `pnpm preview:tide`       | [Home](http://localhost:4005/home?preview=heavy)       |
| Platform UI kit | `pnpm preview:uikit`      | [Components](http://localhost:4000/)                   |
| Tide UI kit     | `pnpm preview:tide-uikit` | [Components](http://localhost:4006/)                   |

For a local installation with PostgreSQL and object storage, start Docker and follow [local development](docs/development/README.md). Use `pnpm dev:stop` to stop the services and keep their volumes.

## Find your way around

| Task                                   | Start here                                               |
| -------------------------------------- | -------------------------------------------------------- |
| Run, update or recover an installation | [Documentation](docs/README.md)                          |
| Add an app                             | [Application contract](docs/development/applications.md) |
| Configure AI                           | [Providers and budgets](docs/intelligence/ai.md)         |
| Change code or documentation           | [Contributing](CONTRIBUTING.md)                          |
| Report a vulnerability privately       | [Security](SECURITY.md)                                  |

Personal OS and Tide share the [Apache License 2.0](LICENSE).
