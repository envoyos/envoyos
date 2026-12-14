# Build an independent application

Journal owns its PostgreSQL database. Local development runs on loopback without an EnvoyOS account, AI key or platform checkout. An installed Journal uses Home for sign-in and requires the entries.read and entries.write grants. Only the owner can write. A confirmed reader invitation shares the entire journal.

## Try the current build

The six libraries are private during development. From the platform checkout, run `pnpm build` and `pnpm test:consumer`. Docker receives the CLI, six archives and test scripts. A temporary registry serves the archives inside that container. Public dependencies still need network access. The check generates all three variants, installs from frozen locks and runs a release dry run. It also checks Journal against a disposable PostgreSQL instance.

For an interactive trial, run `bash scripts/test/Consumer.sh --registry` after the build. Leave it open. In a second terminal outside the workspace, use the printed Node command in place of `envoyos` below. After generation, put the printed registry line in the project’s local `.npmrc` before installing. Remove that line when the registry stops.

[Glass UI](../../packages/glass-ui/README.md) is optional. In a React starter with the test registry configured, run `pnpm add --save-exact @envoyos/glass-ui` and import `GlassPane` from `@envoyos/glass-ui`. The consumer check installs it in Journal and checks its types, React peer and browser bundle.

## Create a project

With the matching CLI and a registry serving its libraries, use Node 26.15.0, pnpm 12.29.0 and Docker Compose v2.

```sh
envoyos create app journal --preview
envoyos create app journal
cd journal
pnpm install
pnpm dev
```

Commit the generated lockfile. The default includes the system UI. Use `--custom` for React with your own styles, `--headless` for the API alone or `--interactive` for prompts. The CLI refuses existing destinations.

Follow the printed local URL. Create an entry, stop the process, run `pnpm dev` again and check the entry. Use `pnpm dev:stop` to stop the database. `pnpm dev:reset` deletes the local Compose volume. The web variants also provide `pnpm preview` with in-memory records.

## Build for a second machine

From the generated Journal directory, run the checks with the same CLI you used to create the project.

```sh
pnpm check
envoyos app build
envoyos app release --dry-run
docker build -t journal:local .
```

For a private package registry, replace the last command with `docker build --secret id=npmrc,src=.npmrc -t journal:local .`. Give the builder a read-only registry credential. The generated Dockerfile mounts it during dependency installation, build and pruning. A loopback registry on the developer machine is unreachable inside a normal Docker build. Use a registry hostname reachable by both machines when generating the lockfile. The temporary registry above is only for local development.

To distribute the image, follow [signing and publisher verification](../operations/applications.md#publish-a-signed-release). Send the signed descriptor to the operator. Keep the private key with the author. The operator should [review and install](../operations/applications.md#review-and-install), then open Journal from Home. Save a test entry, reload it and verify a fresh browser session redirects to sign-in. Review the [backup and removal steps](../operations/applications.md#operate-and-recover) before storing real entries.

## Run as an installed app

Build the app and supply its dedicated DATABASE_URL and the four [installation settings](../../packages/runtime/README.md#installed-applications) to the server at runtime. Keep the credential out of browser builds and source control. The server rejects partial settings. Without them it accepts only loopback traffic.

Use the registered HTTPS origin for the browser and API. The web starter signs in through Home. For a headless app open `/auth/login` to start sign-in. Keep `/health` available for the deployment probe.

## Choose what Journal shares with the host

Use `--grant` on the installation plan or edit the app grants in Console. The app needs only `entries.read` and `entries.write` for its own records.

| Owner search           | Grants                     |
| ---------------------- | -------------------------- |
| Off                    | Omit `search.index`        |
| Titles                 | `search.index`             |
| Full text              | Add `search.content`       |
| Local concept matching | Also add `search.semantic` |

Journal submits up to 16 pending revisions on a list or write. Changing grants retires affected projections. Sign in again and open the app to repopulate them. Installed documents stay in PostgreSQL. The semantic models are local fixtures. Remote embedding and external search delivery are disabled for installed projections.

For attachments, grant `storage.objects.reserve`, `storage.objects.write`, `storage.objects.publish` and `storage.objects.read`. Grant `storage.objects.share` separately for links. Test a link in another browser and revoke it. A recipient can keep a downloaded copy.

Edit the same entry on two devices while one is offline. Reconnect, compare both versions and choose the one to keep. Revoking a device stops its future sync requests. It cannot erase local copies. Treat exported archives as private. Review the import plan before applying it to a new installation. Recreate grants and links separately.

## Add tags

1. Append migration 3 in `server/Migrations.ts`. Create a tags table with a unique name. Keep migrations 1 and 2 unchanged.
2. Add a Tag schema and a tags group for GET /api/tags in `shared/Api.ts`. Reuse the storage failure contract.
3. Implement the group in `server/Tags.ts`. Provide it alongside the entries group. Test the empty result and duplicate-name behavior.
4. Use the generated client for a tags query. Invalidate that query on successful writes. Add the screen under `web/src/routes` if the project has a browser.
5. Restart twice and run `pnpm check`, `envoyos app build` and `envoyos app release --dry-run`. The last command verifies artifacts locally. It never uploads them.

## Enable Journal writing tools

Journal can save entries without a model or a connected account. For an installed Journal, grant `intelligence.use` in Console, then assign profiles to its roles under Model access. Use a local profile for related entries. Journal compares the draft with up to five recent entries. Summaries, tags and rewrites default to private processing. Approval for an external request applies to one draft submission.

To list GitHub issues, grant `connections.list` and `connections.execute`. Bind the `journal` slot to a GitHub account and repository with `github.issues.list`. That operation sends no draft text to GitHub.

## Installed workers and app settings

Declare `intervalMinutes` on a job to request one run per UTC window. Its input must accept `{}`. A worker claim admits the run under the installation’s current revision, hours and capacity. Missed windows are skipped. Set `attempts: 1` for actions that cannot be replayed safely. List optional operations under `optionalCapabilities` and handle denial inside the job. The host checks the current grant and lease for each call.

Request `services.background` only when work must continue outside a browser session. The backend can then use `installed(manifest)`’s `background(ownerId)` for owner-scoped services. This grants no service by itself. The issuer verifies the installation credential, active release, owner and operation. Keep the owner ID in trusted application state. Use the worker’s installed session inside leased jobs.

On a managed host, put optional app variables in `state/applications/<project>/<installation-id>/settings.env` before applying the plan. Create the directory privately and restrict the file to its owner. Use raw `NAME=value` lines without shell quoting. The file survives updates. Generated credentials and installation bindings take precedence. Recreate the app container to pick up edits. On a manual deployment set these variables on the application service directly.
