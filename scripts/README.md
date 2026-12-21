# Workspace commands

Run the repository commands at the workspace root. [bin.ts](bin.ts) dispatches local commands. The release build produces a separate installer for the target host.

| Task                                              | Code                               |
| ------------------------------------------------- | ---------------------------------- |
| Start a local stack                               | [dev](dev)                         |
| Add a product                                     | [starter](../apps/cli/src/starter) |
| Build static sites and render deployment metadata | [web](web)                         |
| Sign and verify releases                          | [distribution](distribution)       |
| Configure a host                                  | [host](host)                       |

Run `pnpm test --project scripts` for [script tests](test). Use `pnpm circular` to check workspace import boundaries.

## Choose the right command

For a local checkout, install the pinned dependencies first. Run these commands one at a time from the root.

```sh
pnpm dev
pnpm dev:stop
pnpm build
node scripts/dist/envoyos.mjs --help
```

The first command watches the API in the foreground. Run the second in another terminal to stop the watcher and Docker services. They retain local state between runs. The build produces the development CLI. Release builds embed the publisher key and feed. The help command lets you inspect its interface without changing a host.

When changing deployment settings, check both the generated files and how the host reads them. Test new defaults with an empty configuration and with an explicit override. Keep private values out of browser metadata and command output.
