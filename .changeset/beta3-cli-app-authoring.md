---
"@envoyos/cli": minor
---

Create, release and connect independent apps from the CLI, and author wallpapers.

- `create app --profile data|background|static` picks the starter. `data`, the default, is a Notes app with an API and PostgreSQL. `background` adds a cleanup job, an outbox and a read-only `search_notes` MCP tool the owner turns on with the optional `mcp.tools` grant. `static` is a browser-only word counter with no server, so it refuses `--headless`.
- `create app --profile background --example provides|uses|subscribes` adds a cross-app example: an operation offered to other apps, a typed call to the `notes` app through a generated contract with a fake-provider test, or a job that reads another app's events.
- A generated app opens its preview only on a loopback host, with `?preview`. Every app gets a `.github/workflows/release.yml` that runs the checks on a `v*` tag and then `envoyos app release` with the `ENVOYOS_RELEASE_KEY` secret.
- `app release` now publishes: it builds the app, pushes the image, pins its digest, signs the release and attaches `release.json` to the GitHub release that hosts read. Give it `--image` and `--repository`, and the key with `--key` or `ENVOYOS_RELEASE_KEY`. `--platform`, `--through`, `--notes` and `--image-platform` are optional. `--dry-run` still only checks the inputs.
- `app contract <app> --from <release.json | URL | manifest.json>` verifies the provider's release and writes typed schemas and a client to `src/contracts/<app>.gen.ts`, or `--out`. `--check` fails when the file is missing or stale.
- `app build` now requires a `profile` in the manifest, and a server app must depend on `@envoyos/runtime`. It warns when an app declares MCP content but provides no operation to the `mcp` audience, since MCP tools are now provided operations.
- `app sign` takes `--platform`, `--through` and `--notes`, and `app sign-tools` signs a tool-only app for owner review.
- `wallpaper create`, `dev`, `validate` and `pack` create, preview, check and pack a web wallpaper into a `.envoywall` archive.
