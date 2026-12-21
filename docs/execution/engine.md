# Operate the workflow engine

Start with `pnpm dev` to run HTTP, scheduling and execution in one server. Compose supplies separate application and engine credentials. The cluster socket listens on loopback inside the container.

To submit work on a running installation, follow [Run and inspect jobs](workflows.md). Split the roles below when you need to operate them separately.

## Split the server by role

1. Apply [application migrations](../platform/database.md) before starting any role. Use the same release, app registry and application database for every process.
2. Set `ROLE` for each process. Run at least one scheduler and one worker, or a single `all` process. The scheduler owns the `workspace.scheduler` singleton. The worker owns the default workflow shards. The `api` role only serves HTTP and writes submissions to the application database.
3. Give each scheduler and worker the same engine database. Supply `ENGINE_DATABASE_URL` with database, login and current schema all named `engine`. The production overlay sets `ENGINE_PASSWORD_FILE` instead. This file takes precedence and uses the `postgres` host on port 5432. Effect installs its own tables after checking the connection.
4. Budget each runner's engine pool separately from its [application pool](../platform/database.md#server-settings). `ENGINE_POOL_MAX` defaults to 5 and accepts 3 through 64. Allow for overlapping processes during upgrades.
5. Give each runner a unique, reachable address. Set `RUNNER_HOST` to loopback or a private IPv4 address on the machine. Set `RUNNER_PORT` to an unused port. Defaults are `127.0.0.1` and `34431`. Keep the socket on a trusted network. Never expose it through the public proxy. Paired devices use the HTTP worker protocol and need no database credentials.

For three processes on the same machine, run each command in a separate shell with the server environment loaded. Build once with `pnpm build` first.

```sh
ROLE=api pnpm start
ROLE=scheduler RUNNER_PORT=34431 pnpm start
ROLE=worker RUNNER_PORT=34432 pnpm start
```

Check the `Runner registered` logs for each address and shard group. Only `api` and `all` expose `/health/ready`. Use the built-in Compose HTTP check on those roles only.

## Recover a stalled run

1. Check PostgreSQL connectivity and the application migration history. For `UnexpectedEngineDatabase`, check the login, target database and schema before restarting.
2. Confirm that a scheduler and a worker own the required groups. A scheduler runs one pass at a time and waits one second between passes. If a pass fails, it logs the error and retries on the next pass.
3. To replace a runner, start its replacement with a different address, then send SIGTERM to the old process. Allow the server its ten-second Compose shutdown window. After an abrupt exit, wait for ownership to move. Each runner refreshes its locks every 10 seconds, and they expire after 30 seconds without refresh. Detection, reassignment and processing add time.
4. Inspect the original run and attempt history before retrying. A run ID and generation identify a single engine execution. A worker can start the same attempt again after a crash. Reconcile uncertain external effects with their provider first. Keep the engine records intact while the cluster is live.
