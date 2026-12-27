# Console

`@envoyos/console` is the owner's admin app for one installation, on `console.<domain>`. The package is private. The edge serves its static build, and every request goes to the API on `api.<domain>`.

The sidebar lists what the owner uses daily and folds the rest under Advanced. Settings has its own sidebar.

| Section           | Pages                                                                 | Feature                                                          |
| ----------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Workspace         | Overview, Inbox, Approvals, Activity                                  | [home](src/features/home), [activity](src/features/activity)     |
| Apps              | Apps, and one page per app                                            | [platform](src/features/platform)                                |
| AI                | Usage, Models, App tasks, Providers, Agents, Budgets, MCP             | [intelligence](src/features/intelligence)                        |
| Connections       | Accounts, App access, Tools, Requests, Webhooks                       | [connections](src/features/connections)                          |
| Files and backups | Files, Uploads, Backups, Retention                                    | [data](src/features/data)                                        |
| Automations       | Automations, Workflows, Runs, Schedules, Queues, Events               | [execution](src/features/execution)                              |
| Monitoring        | Logs, Traces, Metrics, Errors                                         | [observability](src/features/observability)                      |
| Database          | PostgreSQL, Cache, Search index                                       | [data](src/features/data)                                        |
| Server            | Deployments, Machines, Resources                                      | [platform](src/features/platform)                                |
| Settings          | General, Domains, Notifications, Access, Services, Updates, Audit log | [settings](src/features/settings), [access](src/features/access) |

Each app has its own tabs as child routes: `/applications/<slug>` for the overview, then `/connections`, `/deployments`, `/intelligence`, `/resources` and `/settings`. Ctrl+K or Cmd+K searches every page. Ctrl+B or Cmd+B toggles the navigation.

## Preview

```sh
pnpm preview:console
```

This runs Vite on [localhost:4004](http://localhost:4004/?preview=household). The scenarios are `fresh`, `setup`, `household` and `heavy`. `household` has Tide, Drive, Photos, Journal and Library. `heavy` adds generated apps up to 30 and ten thousand runs. Press Ctrl+. or Cmd+. to open the preview panel, switch scenarios and simulate changes.

The preview serves the real `EnvoyosApi` inside the page from [src/preview](src/preview) and never calls a live service. Its limits:

- Time is fixed per tab, so nothing expires while you watch.
- Recent sign-in is a session you pick in the panel, "Owner, verify again", not an age. A live workspace asks the owner to confirm before a few sensitive changes, then sends the change again by itself.
- The panel sets each API area to `normal`, `slow` (2.5 seconds), `loading`, `error`, `offline` or `denied`, so you can check every state without a server.

Release builds leave the preview out unless `WEB_PREVIEW=1`. To check persistence, authorization or a real provider, use a disposable `pnpm dev` stack.

## Change a page

The app follows the layout in [AGENTS.md](../../AGENTS.md#browser-applications).

1. Find the route under [src/routes/\_app](src/routes/_app). Each route mounts a screen from `src/features/<area>/screens` and preloads the atoms that screen reads in its `loader`.
2. Put the queries and mutations in the feature's `atoms/`, components in `components/` and pure rules in `model/`.
3. For a new destination, add it to the feature's `model/pages.ts`. [shell/model/pages.ts](src/features/shell/model/pages.ts) merges them for navigation, search and deep links. Vite regenerates `src/routeTree.gen.ts`. Commit it with the change.
4. Change the matching preview world in [src/preview/world](src/preview/world) in the same commit, then check the empty, loading, failed and narrow states in preview.
5. After changing a provider operation, run `node --conditions=workspace-source scripts/fixtures/PreviewOperations.ts` from the root. It rewrites `src/preview/world/operations.snap`. Commit that file too.

## Test

```sh
pnpm exec vitest run apps/console/test
pnpm test:browser ConsoleRuns.spec.ts
```

The unit tests run in the root `apps` Vitest project. [test/preview](test/preview) covers the preview's actions, encoding, links, live hints, refusals and routes. The `Console*.spec.ts` browser specs open the preview through the edge, so they need a running `pnpm dev` stack. With `TEST_PREVIEW_DEV=true` and `pnpm preview:console` running, they open the Vite server instead and show a fix without a rebuild. See the [browser test guide](../e2e/README.md).
