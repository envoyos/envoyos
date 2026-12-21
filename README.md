# EnvoyOS

Run a private workspace on your own domain. Home lists the apps you enable. Sign in with a password or passkey at `/auth`, manage access and services in Console, and send private links through Share.

Console and Share run on separate hosts. Each independent application has its own image, origin, database and permissions.

## Install

- **With an agent**: give your agent [SKILLS.md](SKILLS.md) and this checkout. Keep passkeys, enrollment secrets and recovery codes private.
- **With the CLI**: install the CLI below, then run its installer on a Linux host.
- **On Dokploy**: use the Compose template from a release that includes it.

Check [GitHub Releases](https://github.com/envoyos/envoyos/releases) for published builds. The example installs `v0.1.0-beta.1`.

```sh
curl -fsSL https://github.com/envoyos/envoyos/releases/download/v0.1.0-beta.1/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
envoyos --help
```

See [the CLI](apps/cli/README.md) to connect to an existing workspace.

## Preview the apps

Install Node.js 26.15.0 and pnpm 12.29.0. From the repository root, run `pnpm install --frozen-lockfile`. Pick one command and open its URL. These previews use sample records.

| Site            | Command                | URL                                                    |
| --------------- | ---------------------- | ------------------------------------------------------ |
| Home            | `pnpm preview:home`    | [Launcher](http://localhost:4001/?preview=home)        |
| Auth            | Same Home process      | [Enrollment](http://localhost:4001/auth?preview=setup) |
| Share           | `pnpm preview:share`   | [Shared file](http://localhost:4003/?preview=file)     |
| Console         | `pnpm preview:console` | [Workspace](http://localhost:4004/?preview=workspace)  |
| Platform UI kit | `pnpm preview:uikit`   | [Components](http://localhost:4000/)                   |

For a local installation with PostgreSQL and object storage, start Docker and run `pnpm dev`. It restarts the API on source edits. Run `pnpm dev:stop` in another terminal to stop the services and keep their volumes.

## Find your way around

| Task                             | Start here                      |
| -------------------------------- | ------------------------------- |
| Change code                      | [Contributing](CONTRIBUTING.md) |
| Run repository commands          | [Scripts](scripts/README.md)    |
| Report a vulnerability privately | [Security](SECURITY.md)         |

EnvoyOS uses the [Apache License 2.0](LICENSE).
