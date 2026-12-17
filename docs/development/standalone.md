# Build an independent application

Start with Notes. It runs on loopback with its own development database. An installed copy uses Home for sign-in and the host’s PostgreSQL service. You need no platform checkout, provider key or account for local development.

## Choose a profile

| Profile          | System UI | Custom UI | Headless | What runs after installation                             |
| ---------------- | --------- | --------- | -------- | -------------------------------------------------------- |
| `static`         | Yes       | Yes       | No       | The edge serves hashed files on the app’s origin         |
| `data` (default) | Yes       | Yes       | Yes      | Notes API and an app database                            |
| `background`     | Yes       | Yes       | Yes      | Notes API and database, plus a worker in the API process |

Use `--custom` for React with your own styles or `--headless` for the API alone. The default is `--system`. A static utility runs entirely in the browser. Its files are public. It has no backend credential, app role, private API or worker. Move to a data app when you need secrets, access checks, server storage or shared records. Choose background when work must survive the request.

## Create a project

Use Node 26.15.0, pnpm 12.29.0 and a matching CLI and package registry. Data and background development also require Docker Compose v2.

The first save takes four shell commands and one form submission, with no file edits.

```sh
envoyos create app notes
cd notes
pnpm install
pnpm dev
```

Open the printed web address. Save a note, press Ctrl+C in the terminal and run `pnpm dev` again. Reload and check the note. Commit the lockfile. `pnpm dev:logs` shows database logs. `pnpm dev:stop` stops the database. Only use `pnpm dev:reset` to delete this project’s local database volume.

To compare the other profiles, run these from the parent directory. Add `--preview` to inspect the file list without writing. The CLI refuses existing destinations.

```sh
envoyos create app counter --profile static --custom
envoyos create app inbox --profile background --headless
```

## Exercise the Notes API

While `pnpm dev` is running, use a second terminal. Repeat the POST with the same body. You should receive the same note ID. Changing the text while reusing the operation ID returns 409. Generate a fresh UUID for each new edit.

```sh
api=http://127.0.0.1:4100/api
curl -fsS "$api/notes" -H 'Content-Type: application/json' \
  -d '{"operation":"c07b34cb-50a6-41e5-9807-a62fff6b04df","title":"First","content":"Hello"}'
curl -fsS "$api/bootstrap"
curl -fsS "$api/archive" -o notes.json
```

`shared/Api.ts` defines the requests and errors. Bootstrap combines the first 20 notes with the current actor’s compact-view preference. Pass the returned `next` value as `before` to `GET /api/notes` until it returns null. The archive contains all live notes. Keep the file private.

## Change the schema

Make one edit in `server/Migrations.ts`. Keep step 1 unchanged. Append a second object to `steps`.

```ts
{ version: 2, sql: "CREATE INDEX notes_title ON notes (title)" }
```

Restart twice. Local startup applies pending steps. Check the existing note after both starts. On the host, the migration command runs separately before activation. The API verifies the schema at startup. Change a shipped schema by adding another step.

## Run cleanup in the background

The background profile adds `server/Automation.ts`. Local deletes clean up immediately. Installed deletes mark a note as trashed and write a `note.cleanup` request in the same transaction. The worker uses the note ID as its retry key and removes only trashed notes. Delete a note, check it disappears from the archive and inspect the cleanup run in Console under Runs. The data profile deletes directly and runs no worker.

## Build for a second machine

Run these in the generated Notes project.

```sh
pnpm check
envoyos app build
envoyos app release --dry-run
docker build -t notes:local .
```

The dry run checks local release inputs. It neither signs nor publishes. For a private registry, build with `docker build --secret id=npmrc,src=.npmrc -t notes:local .`. Give the builder read-only registry access. Choose a registry hostname reachable by the builder when generating the lockfile.

## Run as an installed app

Follow [signing and publisher verification](../operations/applications.md#publish-a-signed-release). Keep the private key with the author. Send the signed descriptor to the operator to [review and install in Console](../operations/applications.md#install-from-console). Static tools require the [managed edge](../operations/applications.md#public-static-tools).

Grant `notes.read` and `notes.write`, plus `jobs.run` for background. Leave optional `telemetry.emit` off to check that saving still works. Notes opens the owner’s private list by default. Open it from Home, save a note and reload. Check that a fresh browser session requires sign-in. For headless apps, use `/auth/login`. The managed host supplies the database and [installation settings](../../packages/runtime/README.md#installed-applications) at runtime. Keep credentials out of browser builds and source control.

Before removing the app, download `/api/archive` from a signed-in browser and verify its contents. It exports notes only. Follow [backup and removal](../operations/applications.md#operate-and-recover) for full recovery or permanent deletion.

## Try the current build

From a platform checkout, run `pnpm build` and `pnpm test:consumer`. The rehearsal copies the CLI, five candidate archives and checks into a clean Docker container. A temporary registry serves those archives. Public dependencies still need network access. The rehearsal installs all eight combinations from frozen locks, checks browser bundles, exercises Notes against disposable PostgreSQL and runs the release dry run.

For an interactive trial run `bash scripts/test/Consumer.sh --registry` after the build. Leave it open. In a second terminal outside the workspace use the printed Node command in place of `envoyos`. Put the printed registry line in the project’s local `.npmrc` before installing. Remove that line when the registry stops. This loopback registry is for local development only.

## Installed workers and app settings

Declare `intervalMinutes` on a job to request one run per UTC window. Its input must accept `{}`. A worker claim admits the run under the installation’s current revision, hours and capacity. Missed windows are skipped. Set `attempts: 1` for actions that cannot be replayed safely. List optional operations under `optionalCapabilities` and handle denial inside the job. The host checks the current grant and lease for each call.

Request `services.background` only when work must continue outside a browser session. The backend can then use `installed(manifest)`’s `background(ownerId)` for owner-scoped services. This grants no service by itself. The issuer verifies the installation credential, active release, owner and operation. Keep the owner ID in trusted application state. Use the worker’s installed session inside leased jobs.

On a managed host, put optional app variables in `state/applications/<project>/<installation-id>/settings.env` before applying the plan. Create the directory privately and restrict the file to its owner. Use raw `NAME=value` lines without shell quoting. The file survives updates. Generated credentials and installation bindings take precedence. Recreate the app container to pick up edits. On a manual deployment set these variables on the application service directly.

## Try workspace access

Generate a fresh data or background app. This beta replaces the starter schema. Use an empty development database for the new starter. Keep existing app databases intact unless you have planned their migration.

1. Save a private note at `/`. Open `/?workspace=family` and save a shopping list. Use `/api/notes?workspace=family` for the same list over HTTP. Names start with a lowercase letter, accept lowercase letters, digits and hyphens, and have at most 48 characters. Core reserves the `test-` prefix.
2. [Invite a contributor](../platform/identity.md#invite-a-family-member-or-tester) to `family` with `notes.read` and `notes.write`. Confirm the claimed identity. Open the app on their device and export. Only the shared list appears. Remove `notes.write` and refresh. Their display preference remains editable.
3. Invite a different guest as a tester for seven days. They see a fictional itinerary. Their changes stay in the trial. Neither guest can trigger owner reminders or owner background jobs.
4. Revoke the invitations. Guest access ends and contributions to the family list remain. The installed app checks for expired trials on startup and hourly. Early revocation leaves trial records inaccessible until cleanup after their original expiry.

Apps declare `access: { actions: ["notes.read", "notes.write"], tester: true }` alongside the database profile and capabilities. A declaration enables the invitation flow. The app still owns row isolation and trial cleanup.

## Share a private note

1. Install a data or background starter with the optional `sharing.documents` grant. Core must be able to reach the registered app origin over HTTPS.
2. Save two private notes. Open **Share** on one. Verify the title and text. Keep **Read** selected and leave **Include future edits** off. To limit access to one guest, copy their guest ID from Console and choose **Named guest only**.
3. Create the link and open it in a separate browser. For a named invitation, sign in and return to the original tab. Select **Open shared item**. Check that the other note and the workspace are absent.
4. Edit the source. The fixed copy stays unchanged. Create a separate live link with **Comment** enabled and verify later edits appear. Reopen **Share** on the note to read the feedback. Revoke both links and verify the next request fails.

The owner API uses `GET` and `POST /api/notes/:id/shares` for review and publication. Submit the reviewed revision and options. If the note changed, repeat the review. Use `DELETE /api/notes/:id/shares/:share` to revoke one link. See [recipient permissions and retention](../platform/identity.md#share-one-document).

## Try an optional service

Install the data profile with only its required permissions. Import a UTF-8 text file up to 100 KB into the draft, save and reload. The file becomes note text in PostgreSQL. This path works without an object store.

Grant `notifications.send` to the installation and reopen Notes. Send a review reminder and check the owner's inbox. The reminder contains no note text. Revoke that optional grant, reopen Notes and use **Export notes**. The note stays readable and appears in the JSON export. A revoked session requires signing in again.

See the [service matrix](../platform/application-services.md) for timeouts, provider requirements and retry rules.
