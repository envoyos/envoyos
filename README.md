# Personal OS

Host your own apps under one domain. Home includes passkey sign-in at `/auth`. Console manages applications, storage and access.

Give your agent [SETUP.md](SETUP.md) to plan, deploy or update an installation on your own infrastructure. Keep the bootstrap secret and recovery codes private.

[Tide](modules/tide/README.md) runs on the shared server and ships as a static web app and a Chromium extension.

For a VPS, use the [signed installer](docs/operations/osctl.md) once a publisher has [released images](docs/operations/publishing.md). The platform uses [Apache-2.0](LICENSE). Tide retains its own notices.

## Install

Use Node.js 26.15.0 and pnpm 12.29.0. With mise, run `mise install` for Node. A recent pnpm reads the pinned package manager from `package.json`. Check `node -v` and `pnpm -v` in this directory.

```sh
pnpm install --frozen-lockfile
```

See the [toolchain](architecture/toolchain.md) for dependency decisions. Application code and local research have separate lifecycles. Follow [AGENTS.md](AGENTS.md) for research setup in a fresh clone.

## Check a change

Run `pnpm check` for formatting, lint, Effect type diagnostics, workspace imports and tests. Run `pnpm build` to emit JavaScript and declarations. Use `pnpm format` to rewrite changed files and `pnpm test:watch` for focused work. Run `pnpm run prepare` to reinstall local Git hooks and the compiler patch if install scripts were disabled.

Use `node --conditions=workspace-source scripts/bin.ts --help` from the repository root. The compiled equivalent is `node scripts/dist/bin.js --help`. The import check parses TypeScript with Oxc. Use explicit relative imports with extensions and workspace packages with source entries under `src/`. It checks static imports, re-exports and literal dynamic imports. Computed imports and custom resolution aliases are outside that check.

See [CI](docs/ci.md) for workflow coverage, cache ownership and timing reports.

## Start local services

With Docker Compose available, run `pnpm dev` for two HTTPS sites, Scalar, PostgreSQL and S3 storage, or `pnpm dev --valkey` to include the cache. Run `pnpm dev:stop` to stop the checkout and keep its volumes. See [local development](docs/development.md) for connection settings and port conflicts.

Follow [identity setup](docs/identity.md) to enroll the owner, pair clients, invite testers and share fixture records. See [storage](docs/storage.md) for resumable uploads, file sharing, R2 setup and recovery. See [workspace services](docs/workspace.md) for preferences, cache profiles and search rebuilds.

See [workflows](docs/workflows.md) to submit jobs, approve reports, schedule work and pair machines.

See [connected accounts](docs/integrations.md) for provider grants, [webhooks](docs/webhooks.md) and [notifications](docs/notifications.md).

See [intelligence](docs/intelligence.md) for model profiles, budgets, retrieval, memory, agents and MCP.

See [events and live updates](docs/events.md) to inspect deliveries, repair a subscriber or connect a static app.

See [database operations](docs/database.md) for Drizzle generation, migration checks, service credentials and upgrade rehearsals.

## Rehearse a Linux host

Follow [host preparation](docs/operations/host.md) on an isolated Linux machine. The host configuration runs PostgreSQL on a private network. See the [release rehearsal](docs/operations/release.md) for the private runtime and static rollback.

## Observe Personal OS

Use the [Dokploy guide](docs/operations/dokploy.md) for a small VPS. Choose a [monitoring profile](docs/operations/monitoring.md), [inspect a trace](docs/operations/tracing.md) or [investigate an incident](docs/operations/console.md).

## Back up and recover

Follow the [recovery runbook](docs/operations/recovery.md) before storing irreplaceable data. Use a fresh volume to [rehearse PostgreSQL recovery](docs/operations/postgres-backup.md), [verify files](docs/operations/object-backup.md) and [review held actions](docs/operations/quarantine.md).
