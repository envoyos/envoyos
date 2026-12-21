# Host health and app limits

In Console, open the application host and check the sample time. The host agent samples every minute by default and after requests. Change the interval under **Settings → Host settings**. The sample becomes stale after three intervals. If a sample is old, check the host agent and PostgreSQL before relying on it.

## Read a sample

The issuer time measures a readiness request to Core on the displayed route. It includes network delay. It does not measure login or model generation. If the route is missing, check that the app image includes the current runtime. See [managed issuer routing](applications.md#how-managed-apps-reach-core).

- The host reports Linux memory, one-minute load, logical CPU count and free space on the PostgreSQL data volume. Load includes tasks waiting for I/O. A load above the core count can point to storage delays.
- Docker probes each service every second while it starts, then once a minute (every 30 seconds in development). A hung service shows as unhealthy after three failed probes, about three minutes. Docker restarts a crashed platform service when it exits, whatever its health.
- Container CPU uses Docker's scale. 100% means one full core. The service list covers this Compose project and managed apps. Other projects may contribute to host load.
- Database totals include indexes. Slow queries have run for over 30 seconds. Dead rows are estimates and deadlocks are cumulative since the last statistics reset. The agent publishes counts without SQL text or row contents.

Under each managed server app, expand **Redacted logs**. The agent samples up to 20 lines from the current container over the last hour. It shows the Docker timestamp and estimates severity and topic from the first 512 characters. The error count covers only this sample. Raw messages stay on the host. The agent marks logs unavailable if the container is missing, the sample exceeds 64 KiB or reading takes longer than three seconds.

## Pause or uninstall an app

In **Applications**, choose **Pause** to stop the app and close its route. This keeps its grants and prevents automatic restarts. Choose **Start** to resume. **Restart** runs the approved version with its saved settings and can interrupt requests.

To uninstall, choose **Disable** and then **Uninstall**. This revokes grants and keeps the database and stored files. Reinstall from the same publisher to use the retained data. You can still export the database separately.

For permanent removal, choose **Delete permanently** and type the app ID. The host removes the database, app recovery points and local deployment files. Core cancels pending uploads and retires this installation's files for the owner. Separate backups and audit records remain. Physical copies stay until storage reconciliation runs after the retention period and any backup holds expire.

## Check PostgreSQL pressure

**Ordinary slots free now** shows how many more clients can connect before PostgreSQL starts protecting its reserved slots. All open client sessions count, including idle connections and migrating apps. The agent excludes its own probe. It samples the cluster and each database in sequence, so the totals can differ during activity.

**Available for apps** shows how much more the host can allocate. It subtracts PostgreSQL’s reserved slots, the platform allowance, two shared migration connections and all app runtime limits. Even a stopped app keeps its budget. After a reduction, extra sessions still count until they disconnect. With 100 connections, three reserved slots and a 24-connection platform allowance, 71 slots remain before the first app. That fits 23 standard pools of three, with two left. Check [memory and CPU](personal-sizing.md) before installing that many apps.

Open **PostgreSQL databases** to compare Core (workspace), the workflow engine and each app. The runtime count shows connections opened by the runtime role, alongside its limit where one exists. Active sessions can include queries waiting for a lock. Investigate the blocking transaction before changing limits. An idle transaction can still hold locks.

Check the app’s **Pool** line for requests waiting to acquire a connection. The checkout time measures how long the readiness probe took to acquire one, including any connection setup. It samples one checkout. Use request traces to investigate slow user actions between samples. If waits persist, reduce import concurrency or shorten transactions. Raise the app limit only when the host has budget.

## Change limits

Expand an active app under Host health. Choose a preset or enter CPU cores, memory in MiB and a PostgreSQL connection limit. Review the values before applying them. A running app restarts. Requests in progress may fail. A stopped app keeps its new limits for the next start. A stale revision or stale limits require a refresh.

| Preset   | Cores |      RAM | Connections |
| -------- | ----: | -------: | ----------: |
| Small    |   0.5 |  256 MiB |           2 |
| Standard |     1 |  512 MiB |           3 |
| Large    |     2 | 1024 MiB |           5 |

The host checks CPU against logical cores, leaves 256 MiB of available RAM after the increase and requires 1 GiB free on the database volume. These checks use a point-in-time sample. Docker limits are ceilings. They do not reserve processor time or memory.

New apps start with their signed recommendation. The runtime pool and role take the requested limit. Console warns when an increase exceeds the last sampled budget. The host rechecks capacity before applying it. During a resize, a failed start or public health check triggers an attempt to restore the previous limits and service. Check the request receipt and logs if recovery fails.

## Respond to incidents

The host groups consecutive failures by condition and service. It keeps open incidents and the last 50 resolved incidents. The owner inbox receives the opening and recovery of an incident. If delivery fails, the agent retries on the next sample while the incident remains open. A failure that clears before delivery remains in host history.

Check RAM and storage below 10% free, one-minute load above the core count, app CPU or active runtime sessions at 90% of the limit, exhausted ordinary connections, overcommitted app limits, unhealthy containers, stopped apps, lock waits, slow queries and idle transactions. RAM and storage also have minimum warning thresholds of 256 MiB and 1 GiB.

For an unexpectedly stopped active app the agent tries to start it three times, with increasing delays. It respects intentional stops and disabled apps. After the third failed start, inspect the app logs, capacity and provider configuration before using Repair. No repair deletes a database.

## Schedule the platform update

On a CLI installation running `envoyos service`, open **Updates**, check for releases, review the version and migration count, and select a maintenance hour and time zone. **Schedule update** approves one release. The equivalent host commands are

```sh
envoyos update plan
envoyos update schedule "$VERSION" --hour 3 --zone Asia/Kolkata
```

Use the version reported by the plan. The first service tick in that local hour rechecks the signed release. It may start immediately if the window is already open. If the host misses that hour, it waits for the next occurrence. Allow downtime for backup, restore onto a fresh volume, migrations and startup checks. The window controls when installation starts. The installation can continue past the hour.

While a schedule exists, automatic and immediate platform updates are on hold. A changed release, failed verification or failed installation pauses the schedule. Check the logs before using **Cancel schedule** or `envoyos update cancel "$VERSION"`. Cancellation resumes the configured policy, which may install a newer release on the next automatic check. In notify mode, check again and review the candidate before scheduling a new attempt. Application update policies run separately.
