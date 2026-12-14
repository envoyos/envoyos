# Build an independent application

Journal is a local, single-user starter. It owns its PostgreSQL database and runs without an EnvoyOS account, AI key or platform checkout. Keep it on loopback. It has no production authentication or host registration.

## Try the current build

The five libraries are private during development. From the platform checkout, run `pnpm build` and `pnpm test:consumer`. Docker receives the CLI, five archives and test scripts. A temporary registry serves the archives inside that container. Public dependencies still need network access. The check generates all three variants, installs from frozen locks and runs a release dry run. It also checks Journal against a disposable PostgreSQL instance.

For an interactive trial, run `bash scripts/test/Consumer.sh --registry` after the build. Leave it open. In a second terminal outside the workspace, use the printed Node command in place of `envoyos` below. After generation, put the printed registry line in the project’s local `.npmrc` before installing. Remove that line when the registry stops.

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

## Add tags

1. Append migration 2 in `server/Migrations.ts`. Create a tags table with a unique name. Keep migration 1 unchanged.
2. Add a Tag schema and a tags group for GET /api/tags in `shared/Api.ts`. Reuse the storage failure contract.
3. Implement the group in `server/Tags.ts`. Provide it alongside the entries group. Test the empty result and duplicate-name behavior.
4. Use the generated client for a tags query. Invalidate that query on successful writes. Add the screen under `web/src/routes` if the project has a browser.
5. Restart twice and run `pnpm check`, `envoyos app build` and `envoyos app release --dry-run`. The last command verifies artifacts locally. It never uploads them.

Use [workspace modules](applications.md) only for trusted code that runs inside the platform.
