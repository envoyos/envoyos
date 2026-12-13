# Pair a machine

A paired machine runs registered work by making outbound HTTPS requests. Keep PostgreSQL, S3 master keys and cluster credentials on the server. The current workload is `image.checksum`. Each worker is scoped to one enabled application.

In Console, open **Machines**, choose a machine and select **Edit machine** to change its display name and icon. These preferences apply to your account. The worker ID and dispatch settings stay the same.

## Enroll a worker

Use a private directory for the credential file. On a machine with the workspace installed, set the deployment domain and an unused file path.

```sh
export ENVOYOS_DOMAIN=envoyos.xyz
export ENVOYOS_WORKER_FILE="$HOME/.envoyos-worker.json"
export ENVOYOS_WORKER_CAPACITY=2
pnpm worker pair --app alpha --label mac
```

`alpha` is a development fixture. Substitute an enabled app in your deployment. For local HTTPS, set `ENVOYOS_DOMAIN=envoyos.localhost`, set `ENVOYOS_HTTPS_PORT` to the development HTTPS port and point `NODE_EXTRA_CA_CERTS` at the development `.envoyos/root.crt`.

1. Follow [device pairing](identity.md#pair-a-client) on the auth host. Inspect the code, app, label, kind `worker` and action `execute`. Approve only your own request within ten minutes.
2. Wait for the worker to save its credential. The CLI creates the file with mode 0600 and refuses to overwrite a file. Keep it private. The credential expires after 30 days. To replace it, revoke the old device and pair again with a new path.
3. On the server, run `pnpm machines list`. With the trusted operator environment, run `pnpm machines configure <id> --capacity 2` to grant checksum work. Pairing alone grants no workload.
4. On the paired machine, run `pnpm worker status` to check the credential and approved capacity. Run `pnpm worker start` to receive work.

## Operate the machine

Submit an `image.checksum` job in the paired app with `{"objectId":"<image UUID>"}` for one of the owner's live image objects. The worker streams the object from a five-minute signed URL. The server checks the returned SHA-256 against the stored digest. The assignment URL stays out of the run history.

The worker advertises 1 to 8 slots. The default is 1. The server uses the lower of the approved and advertised capacities. The checksum workload also has a shared limit of four active attempts and a limit of three per application.

Run `pnpm machines inspect <id>` on the server to check the heartbeat. A worker sends a heartbeat every 15 seconds and renews each active attempt separately. After 45 seconds without renewal, the scheduler can offer the checksum to another approved machine. A completion from an older attempt cannot replace the new result. Without an eligible machine the run waits for capacity until its deadline.

Use `pnpm machines drain <id>` before maintenance. Existing attempts can finish. Run `pnpm machines resume <id>` to accept more work. Use `pnpm machines revoke <id>` to end API access. Already issued download URLs can still work until their expiry.

The equivalent owner routes live under `/system/machines`. Use a fresh owner session for changes. POST to `/:id/capabilities` with `{"capabilities":["image.checksum"],"capacity":2}`. An empty capabilities array removes workload access. POST to `/:id/drain` with `{"draining":true}` or `{"draining":false}`. POST to `/:id/revoke` with `{}`. The `/worker` routes accept worker bearer tokens only. Browser cookies and origin headers are rejected.
