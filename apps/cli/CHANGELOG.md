# @envoyos/cli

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
