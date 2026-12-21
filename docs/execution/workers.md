# Pair a machine

Use one credential per machine and application. The worker makes outbound HTTPS requests to run `image.checksum`. Keep database passwords, S3 master keys and cluster credentials on the server.

In Console, open **Machines**, choose a machine and select **Edit machine** to change its display name and icon. These preferences apply to your account. The worker ID and dispatch settings stay the same.

## Enroll a worker

Use a private directory for the credential file. On a machine with the workspace installed, set the deployment domain and an unused file path.

```sh
export OS_DOMAIN=example.com
export WORKER_FILE="$HOME/.workspace-worker.json"
export WORKER_CAPACITY=2
pnpm worker pair --app alpha --label mac
```

If Home is at `home.example.com`, keep `OS_DOMAIN=example.com` and set `OS_HOME_SUBDOMAIN=home`.

`alpha` is a development fixture. Substitute an enabled app in your deployment. For local HTTPS, set `DOMAIN=os.localhost`, set `HTTPS_PORT` to the development HTTPS port and point `NODE_EXTRA_CA_CERTS` at the development `.envoyos/root.crt`.

1. Follow [device pairing](../platform/identity.md#pair-a-client) at `/auth` on Home. Inspect the code, app, label, kind `worker` and action `execute`. Approve only your own request within ten minutes.
2. Wait for the worker to save its credential. The CLI creates the file with mode 0600 and refuses to overwrite a file. Keep it private. The credential expires after 30 days. To replace it, revoke the old device and pair again with a new path.
3. On the server, run `pnpm machines list`. With the trusted operator environment, run `pnpm machines configure <id> --capacity 2` to grant checksum work. Pairing alone grants no workload.
4. On the paired machine, run `pnpm worker status` to check the credential and approved capacity. Run `pnpm worker start` to receive work.

## Operate the machine

Submit an `image.checksum` job in the paired app with `{"objectId":"<image UUID>"}` for one of the owner's live image objects. The worker streams the object from a five-minute signed URL. The server checks the returned SHA-256 against the stored digest. The assignment URL stays out of the run history.

The worker advertises 1 to 8 slots. The default is 1. The server uses the lower of the approved and advertised capacities. The checksum workload also has a shared limit of four active attempts and a limit of three per application.

Run `pnpm machines inspect <id>` on the server to check the heartbeat. A worker sends a heartbeat every 15 seconds and renews each active attempt separately. It retries a missed renewal and gives up the attempt only when 45 seconds pass without an acknowledged one. After 45 seconds without renewal, the scheduler can offer the checksum to another approved machine. A completion from an older attempt cannot replace the new result. Without an eligible machine the run waits for capacity until its deadline.

Use `pnpm machines drain <id>` before maintenance. Existing attempts can finish. Run `pnpm machines resume <id>` to accept more work. Use `pnpm machines revoke <id>` to end API access. Already issued download URLs can still work until their expiry.

The equivalent owner routes live under `/system/machines`. Use a fresh owner session for changes. POST to `/:id/capabilities` with `{"capabilities":["image.checksum"],"capacity":2}`. An empty capabilities array removes workload access. POST to `/:id/drain` with `{"draining":true}` or `{"draining":false}`. POST to `/:id/revoke` with `{}`. The `/worker` routes accept worker bearer tokens only. Browser cookies and origin headers are rejected.

## Run an installed application worker

Declare jobs in the signed manifest and grant `jobs.run`. Each job may require additional grants. Run `run(manifest, handlers, capacity)` from `@envoyos/runtime/Worker` with `FetchHttpClient.layer`. Set `ENVOYOS_ISSUER` to the API HTTPS origin, `ENVOYOS_INSTALLATION` to the installation UUID and `ENVOYOS_CREDENTIAL` to the backend credential. Keep it off the browser. The background Notes starter starts this worker with the installed API. The default is two slots.

List required operations in the job’s `capabilities` and additional operations in `optionalCapabilities`. An optional operation still needs an active grant when called. The runtime provides an `InstalledSession` scoped to the current assignment and its owner. For MCP, check `assignment.tool` against the selected tool and its write risk before changing data.

Set `intervalMinutes` to an integer from 1 to 1,440 for periodic work. The input schema must accept `{}`. The host submits one job per UTC interval while a worker polls. Missed windows are skipped.

One coordinator sends free capacity and its last availability generation to `POST /installed/worker`. Core checks the durable queue before sleeping. Each claim can lease up to eight jobs, subject to the application and job limits. With all slots busy, the worker waits locally for a slot.

Core registers a waiter before checking PostgreSQL. It releases the transaction before waiting. A committed queue or policy change wakes only workers for that installation. A wake returns an empty batch so the next request rechecks authorization. If notifications stop, workers reconcile within 12 seconds plus transport and admission time. Retry deadlines and periodic boundaries can shorten that wait. A lower `HTTP_IDLE_TIMEOUT_MS` caps the wait at 80% of the socket timeout.

Each API process admits up to four simultaneous claims or waits per installation and 96 across installations. Each installation gets one turn at a time across two concurrent claim transactions. Waiting releases that turn. Worker requests have a separate 128-request limit so parked workers leave room for renewals and results. Temporary transport failures and malformed claim replies retry after a random two to five seconds.

A claim leases the run for at most 45 seconds. The worker renews every 12 seconds and interrupts work on lease loss. A 403 on a renewal or result means the run lost its authorization, for example a paused automation. It ends that run only. A 403 on a claim ends `run` with `Denied`. The starter retries it with a backoff of up to one minute, separately from the outbox dispatcher. Output that breaks the job output schema returns 422 and fails the run without a retry. The scheduler recovers expired attempts within the signed retry count and deadline. Late results cannot replace a newer generation. An installation revision change fences outstanding work.

See [workflow receipts](workflow-receipts.md) for transactional submission, resumable steps and owner recovery after an uncertain send.

Save the assignment ID and result in the same database transaction as the change. Return that result on redelivery. For external writes pass the same ID as the provider’s idempotency key. Reconcile uncertain results if the provider cannot deduplicate. A manual rerun has a new ID and can repeat side effects.

In Console, open **Queues → Application workers** to set the maximum outstanding jobs, concurrent jobs and dispatch window in UTC. A window may cross midnight. Pausing accepts jobs and holds dispatch. Draining rejects new jobs and lets active work finish. Stopping also cancels queued runs and refuses lease renewals. It cannot undo work already committed. Deadlines continue during pauses. The queue view shows active leases, pending work, age since the earliest due time and the reason work is held. Idle means no pending jobs. Check application health separately for worker connectivity.

Track `platform_worker_empty_checks_total`, `platform_worker_claims_total`, `platform_worker_wakes_total` (notification, due or reconcile) and `platform_worker_late_renewals_total`. A late renewal has under 15 seconds of lease remaining. These measurements contain no job arguments.

The owner API exposes `GET /system/worker-policies` and `POST /system/worker-policies/:id`. Send the current revision with each update. Reload the policy after a conflict.
