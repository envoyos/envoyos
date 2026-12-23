# Linked fixtures

Two small SDK apps that use each other through Core. The cross-app browser journey runs against them, and they show the SDK's cross-app features end to end.

- **Linked Alpha** (`linked-alpha`) keeps notes. It provides the `create_note`, `get_note` and `capture_note` operations, resolves `note` references, publishes `note.updated` events and handles the open, share and capture intents. Its declaration is [alpha/app.ts](alpha/app.ts). Other apps build their client from [alpha/shared/Notes.ts](alpha/shared/Notes.ts).
- **Linked Beta** (`linked-beta`) links to Alpha's notes. It calls Alpha through `apps.call`, keeps note references, receives `note.updated` through its `note.seen` job and shares text to Alpha through a Home intent. Its declaration is [beta/app.ts](beta/app.ts).

Each app has a `server/` (routes, worker and migrations in one process), a `web/` page and an `app.ts` declaration.

## Run them

```sh
pnpm dev --app fixtures/linked/alpha --app fixtures/linked/beta --link-all
```

This starts a separate stack with its own settings in `.env.dev.apps.local`. `--link-all` grants every use Beta declares of Alpha. The apps open at `https://linked-alpha.os.localhost:<port>` and `https://linked-beta.os.localhost:<port>`. Use `--apps` with the other dev commands for this stack:

```sh
pnpm dev bootstrap --apps
pnpm dev:stop --apps
```

`pnpm dev --app` runs `pnpm build:fixtures` first, which bundles each app's `app.ts`, `server/Main.ts` and `server/Migrate.ts` into its `dist/` from workspace sources. The [Dockerfiles](alpha/Dockerfile) install only Vite and copy `dist/`, so the images never use a published SDK. The stack serves `web/` from a Vite dev server.

## Test

- [CrossApp.spec.ts](../../apps/e2e/specs/CrossApp.spec.ts) runs the journey on a fresh stack. Start the stack above in one terminal, then run this in another. CI runs the same steps in the `browser-linked` job.

  ```sh
  export TEST_BOOTSTRAP="$(node --conditions=workspace-source scripts/bin.ts dev bootstrap --apps)"
  TEST_LINKED_APPS=true pnpm test:browser CrossApp.spec.ts --project system
  ```

- [LinkedFixtures.test.ts](../../scripts/test/LinkedFixtures.test.ts) checks the links `--link-all` grants: `pnpm exec vitest run scripts/test/LinkedFixtures.test.ts`.
- `pnpm typecheck` covers the sources through [tsconfig.json](tsconfig.json).
