# Console

Console lets the owner inspect workloads, manage access, and configure services. Run `pnpm preview:console` at the repository root and open the [sample workspace](http://localhost:4004/?preview=workspace).

## Change a page

1. Find the file route in [routes](src/routes/_app). Update its screen and data access in the matching [feature](src/features).
2. For a new destination, update the [navigation entries](src/features/shell/model/pages.ts). Vite regenerates `src/routeTree.gen.ts`. Include that file in the change.
3. Use [preview fixtures](src/preview) to check empty results, failures, and narrow screens. Confirm the action works against a disposable installation with the [browser tests](../e2e/README.md).

The [Console guide](../../docs/operations/console.md) covers the signed-in workspace.

## Investigate a slow request

1. Open [Traces](http://localhost:4004/traces?preview=workspace) and select a request. Expand its child spans. Compare each start offset and duration with the parent.
2. Select a span to inspect its fields. Use the trace ID to correlate it with [Logs](http://localhost:4004/logs?preview=workspace). Match the time window to the request.
3. Check [Resources](http://localhost:4004/infrastructure?preview=workspace) for latency or queue changes in the same window. A spike alone does not identify the cause.

## Give an app model access

In a signed-in workspace, connect a provider, create a model profile, then choose the application in **Model access**. Assign a compatible profile to each role and set a budget. Check **Usage** after the first request. The [AI guide](../../docs/intelligence/ai.md) explains how limits apply across roles.

Use Ctrl+. or Cmd+. in preview to switch scenarios. Preview actions use sample records. Test persistence by reloading the live workspace after a save.
