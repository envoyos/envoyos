# Routing fixtures

Alpha and Beta are two static test sites that run on the development stack. They call the same [fixture contract](../contract) over two routes, so the browser tests catch differences in origin checks and path rewrites.

- Alpha, at `alpha.os.localhost`, calls `api.os.localhost/alpha` directly.
- Beta, at `beta.os.localhost`, calls its own `/api`. The edge strips the prefix and forwards to `/beta` on the API.

The server serves them only with `FIXTURES=true`, which `pnpm dev` sets. Keep fixture routes out of production code.

## Views

Each site renders the request monitor at `/`. It checks the API, echoes a message and links to `/request/details`, which loads the build revision on demand. Query strings switch the view:

| Query      | View                                                                                    | Opened by                                                 |
| ---------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `?kit`     | Queries, mutations, live data and uploads through `@envoyos/react` ([Kit.tsx](Kit.tsx)) | [Identity.spec.ts](../../apps/e2e/specs/Identity.spec.ts) |
| `?live`    | The owner's time zone setting, kept live ([Live.ts](Live.ts))                           | [Live.ts](../../apps/e2e/fixtures/Live.ts)                |
| `?demo`    | A signed-in guest's isolated demo records, kept live                                    | [Workspace.ts](../../apps/e2e/fixtures/Workspace.ts)      |
| `?uploads` | Resumable uploads ([Uploads.ts](Uploads.ts))                                            | [Storage.ts](../../apps/e2e/fixtures/Storage.ts)          |

[Request.ts](Request.ts) holds the shared request page. [alpha/main.ts](alpha/main.ts) and [beta/main.ts](beta/main.ts) only pick the API base.

## Build and test

```sh
pnpm build:fixtures
pnpm test:browser Routing.spec.ts
```

`build:fixtures` writes each site to `alpha/dist` and `beta/dist`, which the development edge mounts. It also bundles the [linked fixtures](../linked). Rebuild after you change a site. The edge picks up the new files without a restart. Run the browser test against a fresh `pnpm dev` stack, as the [browser test guide](../../apps/e2e/README.md) describes.

If only Alpha fails, check the API origin and the cross-origin response. If only Beta fails, check the `/api` rewrite in [Edge.ts](../../scripts/dev/Edge.ts).
