# Recover one managed app

In Console, open Applications → Application recovery points. **Create point** pauses the selected app while PostgreSQL makes a copy and checks that the app’s migration role can read it. A running app restarts after the check. A stopped app stays stopped.

**Restore** shows the app name, version, time and database size. Type the app name to confirm. The host checks the active installation, publisher and schema range. It saves a safety copy before replacing the database and settings. It keeps the current signed image and grants, runs that image’s migrations and checks the running app at its public address. If migration or startup fails, the host tries to put the safety copy back. Check the operation receipt and app health before resuming work.

Managed updates take a point before running migrations. If the new release fails migration, startup or the public health check, the host uses that operation’s point to roll back the database before restarting the previous app.

## Limits

- Each point uses a full database copy in the same PostgreSQL cluster. The host checks for twice the source database size plus 64 MiB free before each copy. Allow extra room for writes and WAL.
- Each app keeps two manual points, two pre-update points and the latest safety copy. Restoring a safety copy also keeps the selected copy until the next restore. Purging the app removes its points.
- Settings stay in the private installation directory. Console receives metadata only. Protect the directory and take an [encrypted kit and cluster backup](installation.md#recover-an-encrypted-cli-archive) off the host.
- A restore does not rewind external objects, sent messages, scheduled jobs in the platform database or third-party actions. Check those separately. Restore any missing object versions from your storage provider.

## Test recovery

From the repository root, run `node --conditions=workspace-source scripts/test/AppPoints.ts`. Docker runs the catalog Tide migration and a temporary PostgreSQL cluster. The check restores rows and settings, exercises a failed migration and verifies a second app’s writes survive.
