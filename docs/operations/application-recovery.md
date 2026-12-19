# Recover one managed app

In Console, open Applications → Application recovery points. **Create point** stops just that app while PostgreSQL copies its database. The host checks the copy with the migration login and records a checksum. A running app restarts. A stopped app stays stopped.

A point contains the database and private settings. It cannot recover deleted storage objects, reverse a vendor charge or recall a message. Take an [encrypted kit and cluster backup](installation.md#recover-an-encrypted-cli-archive) off the host. Create fresh points after a beta reset. Copies without checksums cannot be verified.

## Restore

1. Select **Restore**. Check the name, version, time and free space. Allow the size of the current database plus twice the larger database and 64 MiB, with extra space for writes and WAL. Type the exact app name to confirm.
2. The host checks the installation, publisher, schema range, settings and pool limit. Core freezes work for this app and rotates its credential. The host allows up to 30 seconds for shutdown and saves a safety copy before replacing anything.
3. The host restores the data and settings under the current signed image, runs migrations and [checks restored work](../execution/workflow-receipts.md#restore-inventory). Current grants and resource limits stay in force. For a running app the host checks its public address. A stopped app stays stopped.
4. Core activates the next generation and commits the schedule changes together. Old leases cannot finish work. The host then releases approved pending jobs. Check the generation and counts in the receipt.

## If recovery stops

- **Safety copy active** means the selected point failed. The host restored the pre-operation copy and used a fresh generation two above the original. Check app health and the host logs before choosing another point.
- **Blocked** means the host cannot confirm a safe result. Keep the databases, safety copy and private host state intact. Check disk space, PostgreSQL, the current image, the operator and public routing. Restart the host agent if needed. Choose **Repair recovery** and confirm the name. Repair uses the original operation ID and checks whether the swap or activation already committed. A lost reply can leave the app running. Never repeat the swap by hand.
- **Unconfirmed deliveries** need a provider check. Compare the record in Runs with the provider before authorising another send. For held items, check Schedules, app permissions and missing files. The app may need to submit fresh work.
- Recovery details contain the point and operation IDs. Share those IDs when reporting trouble. Never share the private `restore.json`, credentials or settings.

Each app keeps the latest manual, pre-update and safety copies. Up to one more manual and pre-update copy survive within 30 days and an 8 GiB per-app budget. The newest copy of each class takes priority over the budget. Restoring a safety copy also keeps the selected copy until the next restore. Purging the app removes its points. Managed updates take a point before migrations and use it to roll back a failed deployment.

## Export one database

Use an independent export when you need a single app’s SQL without access to the rest of the cluster. On the CLI host, use a private age identity file outside the installation. Generate it once with `age-keygen -o /private/tide.key` or use an existing native age key.

```sh
recipient=$(age-keygen -y /private/tide.key)
envoyos archive export tide --recipient "$recipient" --identity /private/tide.key
envoyos archive verify tide --recipient "$recipient" --identity /private/tide.key --file "$EXPORT"
```

Set `EXPORT` to the printed file under `backups/`. Both commands verify the recipient, decrypt the archive, check the digests and restore the schema and rows as an unprivileged role in a disposable PostgreSQL instance without networking. No running database is replaced. The CLI only saves a new export after the import passes. Copy the file off-host and protect the identity separately.

The encrypted tar contains a custom PostgreSQL dump, checksums and a manifest with release details, managed file references and any listed product keys. It omits file bytes, other databases, database ownership and grants, runtime secrets, app settings and Core jobs. The dump represents the app at its transaction snapshot. Pause app writes if you need references fixed across services. Use the cluster backup for coordinated recovery. Exports are independent full copies and stay until you remove them.

## Test recovery

Run both disposable Docker rehearsals from the repository root. The app rehearsal uses the catalog Tide image by default. To test a candidate, set `POINT_TIDE_RELEASE` to the path of its signed release JSON. The drill verifies the signature and signs a temporary test profile for the same image. It exercises a lost activation reply, migration failure and concurrent writes to another app. The database rehearsal kills the host during copies and replacement.

```sh
docker build -t envoyos-restore-test -f infrastructure/server.Dockerfile .
POINT_SERVER_IMAGE=envoyos-restore-test node --conditions=workspace-source scripts/test/AppPoints.ts
node --conditions=workspace-source scripts/test/PointDatabase.ts
```
