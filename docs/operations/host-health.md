# Host health and app limits

In Console, open the application host and check the sample time. The host agent normally samples every minute and after requests. If a sample is old, check the host agent and PostgreSQL before relying on it.

## Read a sample

The issuer time measures a readiness request to Core on the displayed route. It includes network delay. It does not measure login or model generation. If the route is missing, check that the app image includes the current runtime. See [managed issuer routing](applications.md#how-managed-apps-reach-core).

- The host reports Linux memory, one-minute load, logical CPU count and free space on the PostgreSQL data volume. Load includes tasks waiting for I/O. A load above the core count can point to storage delays.
- Container CPU uses Docker's scale. 100% means one full core. The service list covers this Compose project and managed apps. Other projects may contribute to host load.
- Database totals include indexes. Connection counts exclude the probe itself. The workspace limit is the cluster maximum. Each application's limit is its runtime role limit. Slow queries have run for over 30 seconds. Dead rows are estimates and deadlocks are cumulative since the last statistics reset. The agent publishes counts without SQL text or row contents.

## Change limits

Expand an active app under Host health. Choose a preset or enter CPU cores, memory in MiB and a PostgreSQL connection limit. Review the values before applying them. A running app restarts. Requests in progress may fail. A stopped app keeps its new limits for the next start. A stale revision or stale limits require a refresh.

| Preset             | Cores |      RAM | Connections |
| ------------------ | ----: | -------: | ----------: |
| Small              |   0.5 |  256 MiB |           5 |
| Standard (default) |     1 |  512 MiB |          12 |
| Large              |     2 | 1024 MiB |          20 |

The host checks CPU against logical cores, leaves 256 MiB of available RAM after the increase and requires 1 GiB free on the database volume. These checks use a point-in-time sample. Docker limits are ceilings. They do not reserve processor time or memory.

PostgreSQL keeps two connections per migration role, 24 for the platform and its configured reserved slots. The runtime pool and role take the requested limit. Existing connections can outlive a reduction. During a resize, a failed start or public health check triggers an attempt to restore the previous limits and service. Check the request receipt and logs if recovery fails.

## Respond to incidents

The host groups consecutive failures by condition and service. It keeps open incidents and the last 50 resolved incidents. The owner inbox receives the opening and recovery of an incident. If delivery fails, the agent retries on the next sample while the incident remains open. A failure that clears before delivery remains in host history.

Check RAM and storage below 10% free, one-minute load above the core count, app CPU or database sessions at 90% of the limit, unhealthy containers, stopped apps, lock waits, slow queries and idle transactions. RAM and storage also have minimum warning thresholds of 256 MiB and 1 GiB.

For an unexpectedly stopped active app the agent tries to start it three times, with increasing delays. It respects intentional stops and disabled apps. After the third failed start, inspect the app logs, capacity and provider configuration before using Repair. No repair deletes a database.

## Schedule the platform update

On a CLI installation running `envoyos service`, open **Updates**, check for releases, review the version and migration count, and select a maintenance hour and time zone. **Schedule update** approves one release. The equivalent host commands are

```sh
envoyos update plan
envoyos update schedule "$VERSION" --hour 3 --zone Asia/Kolkata
```

Use the version reported by the plan. The first service tick in that local hour rechecks the signed release. It may start immediately if the window is already open. If the host misses that hour, it waits for the next occurrence. Allow downtime for backup, restore onto a fresh volume, migrations and startup checks. The window controls when installation starts. The installation can continue past the hour.

While a schedule exists, automatic and immediate platform updates are on hold. A changed release, failed verification or failed installation pauses the schedule. Check the logs before using **Cancel schedule** or `envoyos update cancel "$VERSION"`. Cancellation resumes the configured policy, which may install a newer release on the next automatic check. In notify mode, check again and review the candidate before scheduling a new attempt. Application update policies run separately.
