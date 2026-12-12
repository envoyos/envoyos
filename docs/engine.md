# Run the workflow engine

Start with `pnpm dev`. The server runs HTTP, scheduling and execution in one process. The Compose configuration supplies separate application and engine credentials. The cluster socket binds to loopback inside the container.

## Split the server by role

1. Apply [application migrations](database.md) before starting any role. Use the same release, app registry and application database for every process.
2. Set `ENVOYOS_ROLE` for each process. Run at least one scheduler and one worker, or a single `all` process. The scheduler owns the `envoyos.scheduler` singleton. The worker owns the default workflow shards. The `api` role only serves HTTP and writes submissions to the application database.
3. Give each scheduler and worker the same engine database. Supply `ENVOYOS_ENGINE_DATABASE_URL` with database, login and current schema all named `envoyos_engine`. The production overlay sets `ENVOYOS_ENGINE_PASSWORD_FILE` instead. This file takes precedence and uses the `postgres` host on port 5432. Effect installs its own tables after checking the connection.
4. Budget each runner's engine pool separately from its [application pool](database.md#server-settings). `ENVOYOS_ENGINE_POOL_MAX` defaults to 8 and accepts 3 through 64. Allow for overlapping processes during upgrades.
5. Give each runner a unique, reachable address. Set `ENVOYOS_RUNNER_HOST` to loopback or a private IPv4 address on the machine. Set `ENVOYOS_RUNNER_PORT` to an unused port. Defaults are `127.0.0.1` and `34431`. Keep the socket on a trusted network. Never expose it through the public proxy. Paired devices use the HTTP worker protocol and need no database credentials.

For three processes on the same machine, run each command in a separate shell with the server environment loaded. Build once with `pnpm build` first.

```sh
ENVOYOS_ROLE=api pnpm start
ENVOYOS_ROLE=scheduler ENVOYOS_RUNNER_PORT=34431 pnpm start
ENVOYOS_ROLE=worker ENVOYOS_RUNNER_PORT=34432 pnpm start
```

Check the `Runner registered` logs for each address and shard group. Only `api` and `all` expose `/health/ready`. Use the built-in Compose HTTP check on those roles only.

## Recover a stalled run

1. Check PostgreSQL connectivity and the application migration history. For `UnexpectedEngineDatabase`, check the login, target database and schema before restarting.
2. Confirm that a scheduler and a worker own the required groups. A scheduler runs one pass at a time and waits one second between passes. If a pass fails, it logs the error and retries on the next pass.
3. To replace a runner, start its replacement with a different address, then send SIGTERM to the old process. Allow the server its ten-second Compose shutdown window. After an abrupt exit, wait for ownership to move. Locks expire after 15 seconds without refresh. Detection, reassignment and processing add time.
4. Inspect the original run and attempt history before retrying. A run ID and generation identify a single engine execution. A worker can start the same attempt again after a crash. Reconcile uncertain external effects with their provider first. Keep the engine records intact while the cluster is live.
