# Console

Console lets the owner inspect workloads, manage access, and configure services. Run `pnpm preview:console` at the repository root and open the [sample workspace](http://localhost:4004/?preview=workspace).

## Check a new installation

Open the [empty overview](http://localhost:4004/overview?preview=empty). The setup checklist opens automatically when no independent apps are installed. Check provider configuration and recovery evidence before putting data on the installation. An app is optional.

Press Ctrl+B or Cmd+B to toggle navigation. Ctrl+K or Cmd+K opens search. In **Settings**, review **Notifications** for verified destinations before adding delivery rules. Inbox receives alerts even when no channel is connected. Select a message in Home or Inbox to open it. Choose **Delivery history** to check where it was sent.

## Change a page

1. Find the file route in [routes](src/routes/_app). Update its screen and data access in the matching [feature](src/features).
2. For a new destination, update the [navigation entries](src/features/shell/model/pages.ts). Vite regenerates `src/routeTree.gen.ts`. Include that file in the change.
3. Use [preview fixtures](src/preview) to check empty results, failures, and narrow screens. Confirm the action works against a disposable installation with the [browser tests](../e2e/README.md).
4. After changing a provider operation, run `node --conditions=workspace-source scripts/fixtures/PreviewOperations.ts` at the repository root. It rewrites `src/preview/world/operations.snap` from the live catalogue. Include that file in the change.

The [Console guide](../../docs/operations/console.md) covers the signed-in workspace.

## Investigate a slow request

1. Open [Traces](http://localhost:4004/traces?preview=workspace) and select a request. Expand its child spans. Compare each start offset and duration with the parent.
2. Select a span to inspect its fields. Use the trace ID to correlate it with [Logs](http://localhost:4004/logs?preview=workspace). Match the time window to the request.
3. Check [Resources](http://localhost:4004/infrastructure?preview=workspace) for latency or queue changes in the same window. A spike alone does not identify the cause.

## Review an independent app

Choose **Metrics**, **Logs** or **Traces** in the application header to open Observability with that app and time range selected. **Deployments** shows the app version and links to updates. For registered apps, the host release is listed separately.

Use **Resources** to edit storage limits and pause or resume scheduled jobs. Choose **History** for recent attempts and failures. **Intelligence** shows the app’s spend and request count over 30 days. Its links keep the app selected in Usage, Budgets and Model access.

Open [Journal](http://localhost:4004/applications/journal?preview=workspace&tab=settings) in Settings to check an operation against the saved permissions. Change an optional permission and review the grant or revocation before saving. Under **Deployments**, expand an audit event to see who made the change and which release it affected. Export JSON includes the filtered events, up to the latest 1,000.

**Invite guest** appears on apps with guest support. Choose a workspace, permissions and duration. A tester gets a separate workspace for up to 30 days. Share the one-time link privately. After the claim, verify the guest ID through another trusted channel and approve it in **Settings → Members**. Use this page to reduce permissions, revoke a single grant or disable a person everywhere. [Library](http://localhost:4004/applications/library?preview=workspace&tab=settings) shows a disabled installation with an operator-locked name.

## Review a shared item

Open **Members** and copy the guest ID from a confirmed, active invitation. Use that ID in the source app to share one item with the guest.

In [Shares](http://localhost:4004/shares?preview=workspace), open a grant to check its recipient, actions, expiry, and revision policy. The activity panel shows matching entries among the latest 50 audit events. Open **Audit log** to review older entries by share ID.

A link at its limit can still have open sessions. Choose **Revoke share** to stop new requests. Earlier downloads stay with the recipient. If an app changed, revoke the unavailable grant and review a new share in the source app.

## Give an app model access

In a signed-in workspace, connect a provider, create a model profile, then choose the application in **Model access**. Assign a compatible profile to each role and set a budget. Check **Usage** after the first request. The [AI guide](../../docs/intelligence/ai.md) explains how limits apply across roles.

In [Activity](http://localhost:4004/activity?preview=workspace), select a row or a point to see its details. Press W, M, Q or Y to switch between week, month, quarter and year. Choose **Today** to return to the current date.

Use Ctrl+. or Cmd+. in preview to switch scenarios. Preview requests use sample records and wait 300 ms so you can see loading states. Test persistence by reloading the live workspace after a save.

Preview has no session age, so it never asks for a fresh sign-in. On a live workspace, installing, scheduling or rolling back a release, changing the domain and changing host providers need a sign-in from the last five minutes. Console links to the sign-in page when one is older.
