# Worker

`@envoyos/worker` runs delegated work on a paired machine. The CLI mounts it as `envoyos worker`. In a checkout, `pnpm worker` runs the same commands from source.

The only workload today is an image checksum. The worker downloads an HTTPS image URL, hashes it with SHA-256 and reports the digest. A download has 30 minutes. The worker renews each lease every 15 seconds while it works.

## Configure

The worker reads these variables:

| Variable            | Meaning                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `OS_DOMAIN`         | The installation domain. `DOMAIN` is the fallback.                                       |
| `WORKER_FILE`       | Where the credential is stored. `pair` creates it with mode 600 and never overwrites it. |
| `HTTPS_PORT`        | The edge port. The default is 443.                                                       |
| `OS_HOME_SUBDOMAIN` | Set to `home` when Home runs on `home.<domain>`.                                         |
| `WORKER_CAPACITY`   | Attempts to run at once, from 1 to 8. The default is 1.                                  |

## Pair and run

```sh
export OS_DOMAIN=example.org
export WORKER_FILE="$HOME/.envoyos-worker"
pnpm worker pair --app studio --label studio
pnpm worker status
pnpm worker start
```

`pair` prints a code. Approve it in Home under More options, then Pair a device. The command polls every 10 seconds until you approve or the code expires. The machine then appears in Console under Machines.

`start` claims work only when a local slot is free. If the server is unavailable, claims and heartbeats retry with a backoff of up to 30 seconds, and running attempts continue. A refusal, a revoked credential or a denied machine stops all running work. Stopping the process keeps the pairing. Before you retire the machine, revoke its device in Console under Devices.

## Code

- [Command.ts](src/Command.ts): the `pair`, `status` and `start` commands.
- [Pairing.ts](src/Pairing.ts): enrollment and the stored credential, bound to `https://api.<domain>/worker/`.
- [Execution.ts](src/Execution.ts): claims, leases, heartbeats and the checksum job.
- [Transport.ts](src/Transport.ts): requests and the `WorkerError` reasons.
- [WorkerConfig.ts](src/config/WorkerConfig.ts): the settings above.

## Test

```sh
pnpm exec vitest run apps/worker/test
```

The tests run in the root `cli` Vitest project. [apps/cli](../cli) depends on this package.
