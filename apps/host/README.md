# Host

`@envoyos/host` holds the server-only commands that run a portable installation: setup, updates, backups, off-site archives, recovery and the installed apps. It also holds the host agent, the container that applies app changes on the Docker host. The package is private. The CLI in [apps/cli](../cli) mounts its commands at the top level of `envoyos` and under `envoyos app`.

Run the commands on the Docker host, inside the installation directory. Commands that change the host take the lock in [HostLock.ts](src/HostLock.ts), so two of them never run at once. `unlock --force` clears a lock that a crashed command left behind. Every failure is one of the errors in [HostError.ts](src/HostError.ts).

## Commands

| Area           | Commands                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup          | `init`, `install`, `deploy`, `setup`, `doctor`, `bootstrap`, `kit`                                                                                   |
| Settings       | `config validate`, `config plan`, `config apply`, `config example`                                                                                   |
| Services       | `start`, `stop`, `restart`, `service`, `unlock`                                                                                                      |
| Updates        | `update check`, `update plan`, `update schedule`, `update cancel`, `update apply`, `rollback`                                                        |
| Backups        | `backup`, `backup list`, `restore`, `volumes list`, `volumes prune`                                                                                  |
| Off-site       | `archive now`, `archive list`, `archive check`, `archive drill`, `archive recover`, `archive restore-files`, `archive export`, `archive verify`      |
| Recovery       | `recover`, `recover-points`, `recover-browser`, `recover-owner`, `kit-tar`                                                                           |
| Installed apps | `app install`, `app update`, `app disable`, `app enable`, `app remove`, `app purge`, `app doctor`, `app lock`, `app list`, `app sync`, `app recover` |

Run `envoyos <command> --help` for the flags. In a checkout, `pnpm envoyos <command> --help` runs the same CLI from source.

`app install` and `app update` work in two steps. `--plan` verifies the signed release and prints an approval. `--apply <approval> --publisher <fingerprint>` confirms it.

```sh
envoyos app install release.json --plan
envoyos app install release.json --apply <approval> --publisher <fingerprint>
```

## Main modules

- [Main.ts](src/Main.ts): the command tree (`hostCommands`, `applicationCommands`) and `operator`, which forwards to the operator command inside the server.
- [Agent.ts](src/Agent.ts): the host agent. It is the only consumer of the installation's private request queue, so the web process never touches Docker. [BundleAgent.ts](../../scripts/distribution/BundleAgent.ts) bundles it into the `agent` image.
- [HostTick.ts](src/HostTick.ts) and [Ticks.ts](src/Ticks.ts): the loop behind `service`. One pass resumes an interrupted change, runs a queued Console request, then a due update or the release check.
- [Updates.ts](src/Updates.ts), [CoreUpdate.ts](src/CoreUpdate.ts) and [Feed.ts](src/Feed.ts): signed releases from the update channel.
- [ManagedApps.ts](src/ManagedApps.ts), [AppReconcile.ts](src/AppReconcile.ts) and the other `App*.ts` files: installed apps, their containers, routes and databases.
- [Recovery.ts](src/Recovery.ts), [RecoverKit.ts](src/RecoverKit.ts) and the `Archive*.ts` files: recovery kits, off-site snapshots and app archives.

## Exports

| Entry point                 | Used by                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| `@envoyos/host/Main`        | The CLI's command tree and its app starter (`signRelease`, `staticFiles`) |
| `@envoyos/host/AppDatabase` | `scripts/dev` and the server's database tests                             |
| `@envoyos/host/AppRoutes`   | `scripts/dev`                                                             |
| `@envoyos/host/Docker`      | `scripts/dev`                                                             |
| `@envoyos/host/HostError`   | The CLI's failure reporting                                               |
| `@envoyos/host/Manifest`    | `scripts/distribution`                                                    |

`./internal/*` is closed.

## Test

```sh
pnpm exec vitest run --project host
```

The tests live in [test](test), with Docker and release fakes in [test/fixtures](test/fixtures). [scripts/test](../../scripts/test) holds the shell rehearsals of the installer and recovery kit.
