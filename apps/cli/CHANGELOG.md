# @envoyos/cli

## 0.1.0-beta.6

### Patch Changes

- Updated dependencies [405375e]
  - @envoyos/api@0.1.0-beta.6
  - @envoyos/worker@0.1.0-beta.6
  - @envoyos/host@0.1.0-beta.6
  - @envoyos/applications@0.1.0-beta.6
  - @envoyos/protocol@0.1.0-beta.6
  - @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Minor Changes

- d06d015: A simpler Console. Daily pages come first and server pages fold under Advanced. Every page uses the same tables, forms, icons and settings rows, with less text and short names. The UI kit adds `SettingsList`, `SettingsRow`, `InfoTip` and `Disclosure`.
- d06d015: Set everything up once. After the owner account, setup offers file storage, backups, AI, Telegram, Axiom and your first apps on one page each. Every step can wait, and the same forms are in Settings, Services. A key is checked with its provider before it is saved.

### Patch Changes

- Updated dependencies [a4beb65]
- Updated dependencies [6fe3025]
- Updated dependencies [d06d015]
- Updated dependencies [7d5a2b1]
- Updated dependencies [d06d015]
- Updated dependencies [d06d015]
  - @envoyos/api@0.1.0-beta.5
  - @envoyos/protocol@0.1.0-beta.5
  - @envoyos/worker@0.1.0-beta.5
  - @envoyos/host@0.1.0-beta.5
  - @envoyos/applications@0.1.0-beta.5
  - @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Minor Changes

- 299bbf5: The app catalog offers the newest Tide release, without waiting for an EnvoyOS release. The host looks every six hours, checks the publisher's signature and keeps the bundled release as the offer when it can't reach GitHub or the newest one needs a newer platform. Catalog rows no longer carry `refresh`.
- 97908a3: Install a catalog app in one step. When an app needs no answers from you, Console shows its permissions beside an Install button, and the host reviews and installs it from that one approval. The host still stops for your review if the plan would replace an app or connect to another one.

### Patch Changes

- 50a1e1e: Console finds app updates on GitHub again. GitHub refused every request because the host didn't name itself.
- Updated dependencies [299bbf5]
  - @envoyos/protocol@0.1.0-beta.4
  - @envoyos/host@0.1.0-beta.4
  - @envoyos/applications@0.1.0-beta.4
  - @envoyos/api@0.1.0-beta.4
  - @envoyos/worker@0.1.0-beta.4
  - @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- 811c686: Create, release and connect independent apps from the CLI, and author wallpapers.
  
  - `create app --profile data|background|static` picks the starter. `data`, the default, is a Notes app with an API and PostgreSQL. `background` adds a cleanup job, an outbox and a read-only `search_notes` MCP tool the owner turns on with the optional `mcp.tools` grant. `static` is a browser-only word counter with no server, so it refuses `--headless`.
  - `create app --profile background --example provides|uses|subscribes` adds a cross-app example: an operation offered to other apps, a typed call to the `notes` app through a generated contract with a fake-provider test, or a job that reads another app's events.
  - A generated app opens its preview only on a loopback host, with `?preview`. Every app gets a `.github/workflows/release.yml` that runs the checks on a `v*` tag and then `envoyos app release` with the `ENVOYOS_RELEASE_KEY` secret.
  - `app release` now publishes: it builds the app, pushes the image, pins its digest, signs the release and attaches `release.json` to the GitHub release that hosts read. Give it `--image` and `--repository`, and the key with `--key` or `ENVOYOS_RELEASE_KEY`. `--platform`, `--through`, `--notes` and `--image-platform` are optional. `--dry-run` still only checks the inputs.
  - `app contract <app> --from <release.json | URL | manifest.json>` verifies the provider's release and writes typed schemas and a client to `src/contracts/<app>.gen.ts`, or `--out`. `--check` fails when the file is missing or stale.
  - `app build` now requires a `profile` in the manifest, and a server app must depend on `@envoyos/runtime`. It warns when an app declares MCP content but provides no operation to the `mcp` audience, since MCP tools are now provided operations.
  - `app sign` takes `--platform`, `--through` and `--notes`, and `app sign-tools` signs a tool-only app for owner review.
  - `wallpaper create`, `dev`, `validate` and `pack` create, preview, check and pack a web wallpaper into a `.envoywall` archive.
- 811c686: Host commands cover setup, scheduled updates, off-site backups and disaster recovery.
  
  - `install` sets up and deploys a fresh installation in one step. `init` gains `--https` and `--https-apps` for managed public certificates on ports 80 and 443, `--routing explicit|wildcard`, `--home-subdomain` to serve Home on `home.<domain>`, and `--browser-setup` to let the first visitor create the owner account.
  - `setup` checks the HTTPS routes and prints the owner checklist. `setup --reopen` lets the first visitor claim an unowned workspace for 10 minutes.
  - `update schedule <version> --hour <0-23> --zone <IANA zone>` approves a version for automatic update in a daily hour, and `update cancel <version>` withdraws it.
  - `archive now`, `list`, `check` and `drill` send, list, check and test-restore off-site snapshots. `archive export <slug>` and `archive verify <slug>` write and check one app's data as an age-encrypted archive. `archive recover <snapshot>` restores Core from a snapshot into a new database volume, and `archive restore-files` publishes the file copies again after a kit recovery.
  - `kit` encrypts the installation's secrets and host state for offline recovery. `recover --kit <file> --snapshot <id> --fenced` rebuilds a lost host in an empty directory, `recover-points --kit <file>` lists what a Console kit can restore, `recover-browser` runs the same rebuild as a local browser wizard, `recover-owner` enrolls the replacement owner, and `kit-tar` streams a Console kit to an isolated recovery job.
  - `volumes list` shows Core database volumes, and `volumes prune` removes retired ones after a later backup or 7 days.
  - `unlock --force` removes a host lock a crashed command left behind. A busy host now names the process that holds the lock.
- 811c686: Remote commands print a table, or `key: value` lines for one record, instead of indented JSON. Scripts that parse the output must pass `--json`, which writes compact JSON. `logs --follow --json` writes one record per line.
  
  - A failed command prints one sentence and, where there is one, the next step to take, instead of the error tag. Pass `--debug` to print the full cause and stack.
  - Exit codes say what went wrong: 2 for a bad argument or flag, 77 when the installation refused the terminal, 69 when it, a health check or the keychain did not answer, and 1 when a step such as pairing, a lockfile or a build is missing.
  - The paired server now replies to the terminal as `{ command, data }`. Upgrade the CLI and the installation together.
  - `logout` removes the local credential even when the server has already revoked it, and `login` says when a pairing code expired or was already used.
- 153913f: `app release` derives the schema range from the app's migrations, `app contract` follows GitHub's release redirect, and `app build` names the manifest key it refused. Host commands gain `backup list`, repeatable `--link` and `--confirm` on `app install` and `app update`, help text for every command and flag, Console links for revocations, and failure messages that say why Core refused an app. Failed app updates retry up to three times, and an automatic Core update that failed before the stack stopped is tried again. `contexts.json`, the Core release descriptor and recovery kits now carry a format version: remove an older `contexts.json` and add your contexts again, re-sign Core releases, and save new recovery kits.
- 09f0db0: Signed app releases now carry a descriptor `format` and an `issued` time, and verify over canonical JSON, so key order no longer matters. Sign your app again with `envoyos app release`: releases signed by an earlier beta no longer verify.

### Patch Changes

- de4b215: `envoyos worker start` keeps running checksums through a brief server outage and retries the claim or heartbeat with a backoff of up to 30 seconds. A refused request (a 4xx other than 401, 408 or 429) now stops the worker instead of retrying every 10 seconds forever.
- Updated dependencies [b633768]
- Updated dependencies [b0f96d1]
- Updated dependencies [cde2bea]
- Updated dependencies [33b261d]
- Updated dependencies [fce9be7]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [c5eba27]
- Updated dependencies [7182f2b]
- Updated dependencies [1e2bbf5]
- Updated dependencies [ef9fe72]
- Updated dependencies [6d1385b]
- Updated dependencies [34b3ac3]
- Updated dependencies [1ea5f24]
- Updated dependencies [731e613]
- Updated dependencies [4c96243]
- Updated dependencies [b0f96d1]
- Updated dependencies [153913f]
- Updated dependencies [abb8582]
- Updated dependencies [51c4818]
- Updated dependencies [78a583c]
- Updated dependencies [a985de2]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
- Updated dependencies [d9b32ea]
- Updated dependencies [8d07fe1]
- Updated dependencies [1c87ff3]
- Updated dependencies [a8c12d8]
  - @envoyos/api@0.1.0-beta.3
  - @envoyos/protocol@0.1.0-beta.3
  - @envoyos/sdk@0.1.0-beta.3
  - @envoyos/worker@0.1.0-beta.3
  - @envoyos/host@0.1.0-beta.3
  - @envoyos/applications@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- Updated dependencies [347b790]
- Updated dependencies [8f26505]
- Updated dependencies [96cd927]
- Updated dependencies [dd4c97f]
  - @envoyos/sdk@0.1.0-beta.2
  - @envoyos/protocol@0.1.0-beta.2
  - @envoyos/scripts@0.1.0-beta.2
  - @envoyos/worker@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- @envoyos/worker@0.1.0-beta.1
  - @envoyos/protocol@0.1.0-beta.1
  - @envoyos/sdk@0.1.0-beta.1
  - @envoyos/scripts@0.1.0-beta.1

## 0.1.0-beta.0

### Minor Changes

- 5ad3b8b: Refresh passkey sign-in, enrollment, recovery, invitation and device access screens with focused panels and theme-aware scenes.
- 74a4032: Web applications can declare desktop shortcuts, search commands and text widgets in their signed release. Home lists these links while the installation is active and healthy.
- 6ed9021: Web apps can publish metrics, trends, lists and groups of shortcuts alongside text widgets. Home renders signed widget content and opens links at the app's registered origin.
- 13e6993: Declare versioned jobs, events, tools, notification categories and Telegram commands. Run workers over authenticated outbound leases. Generate Journal with durable event publication and idempotent job receipts.
- 9a53360: Start the EnvoyOS release line with a core-only installation. Applications can ship separately. Use the envoyos CLI and initialize a fresh database.
- b162d72: Personalize Home with live wallpapers, redesigned icons and your own notes, world clocks, countdowns and quick links. Enable widgets from installed apps in Personalization.
- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 9d222e8: Run installed migrations separately from the application. Add versioned object, sharing, processing, search, cache, offline sync and archive contracts. Generate a Journal application and verify an isolated application restore.
- ec2c03d: Sign and review application releases, deploy them independently and authorize each request against current installation grants. Use Home for passkey sign-in and Console for access, naming and audit history.
- 659a5c6: Home now includes three animated wallpapers with independent motion controls and retains custom photo uploads. Retired backgrounds fall back to Alpine glow.
- 2588518: Home now opens a personal desktop with shortcuts, folders, widgets, window controls, wallpaper preferences and application commands.
- cb33b7e: Declare model roles, use scoped accounts and run approved agents through an installed session. Generate Journal with optional writing tools and a GitHub issue reader.
- 21c934b: Use signed installations for all applications. Declare periodic jobs and optional worker permissions. Support owner-scoped background operations and split Drizzle migrations at statement boundaries.

### Patch Changes

- b053225: Keep private registry settings available when the generated Dockerfile builds and prunes dependencies. Supply the project registry file with `docker build --secret id=npmrc,src=.npmrc .`.
- Updated dependencies [74a4032]
- Updated dependencies [6ed9021]
- Updated dependencies [13e6993]
- Updated dependencies [3fc9b7c]
- Updated dependencies [9d222e8]
- Updated dependencies [ec2c03d]
- Updated dependencies [19f3531]
- Updated dependencies [cb33b7e]
- Updated dependencies [21c934b]
  - @envoyos/sdk@0.1.0-beta.0
  - @envoyos/protocol@0.1.0-beta.0
  - @envoyos/scripts@0.1.0-beta.0
  - @envoyos/worker@0.1.0-beta.0
