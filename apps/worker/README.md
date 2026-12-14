# Worker

Use `envoyos worker` with the installed CLI or `pnpm worker` in a source checkout.

Run approved workloads on a paired machine. Set `OS_DOMAIN` to the installation domain and `WORKER_FILE` to a private credential path. Set `OS_HOME_SUBDOMAIN=home` when Home runs on the `home.` subdomain. Use `HTTPS_PORT` for a nonstandard port.

1. Run `pnpm worker pair --app <id> --label <name>` at the repository root with your app ID and machine name.
2. Approve the pairing and run `pnpm worker status`.
3. Run `pnpm worker start` to accept work.

[Pairing.ts](src/Pairing.ts) handles enrollment. [Execution.ts](src/Execution.ts) runs supported jobs. Follow the [worker guide](../../docs/execution/workers.md) to revoke a machine.

## Pair a development machine

Choose an enabled app ID and a label you can recognize when approving the device. Use a separate credential file for each installation.

```sh
export OS_DOMAIN=example.org
export WORKER_FILE="$HOME/.envoyos-worker"
pnpm worker pair --app studio --label studio
pnpm worker status
pnpm worker start
```

Complete approval before checking status. Keep the file readable only by the account running the worker. If status succeeds but no work arrives, compare the paired app and supported job types with the queued workload. Stopping the process leaves the pairing in place. Revoke it before retiring the machine.
