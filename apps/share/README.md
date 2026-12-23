# Share

`@envoyos/share` is the page a recipient opens from a share link, on `share.<domain>`. It shows a file, a collection, a document or text, takes uploads to a drop link and sends comments when the owner allows them. The recipient needs no account. The package is private, and the edge serves its static build.

## How a link opens

The link's secret is the URL fragment. [client.tsx](src/client.tsx) takes it out of the address bar before anything renders and redeems it once through the same origin ([redeem.ts](src/features/share/atoms/redeem.ts)). A second redemption could spend another use of a limited link, so the page never retries it. Keep the fragment out of telemetry, logs and screenshots.

The session that redemption returns lasts 15 minutes without use, slides with each request and ends at most 12 hours after redemption or at the share's expiry. The page checks access every 30 seconds while it is visible and when the tab regains focus. It hides the content while the tab is hidden. Leaving or reloading the page ends access, and the recipient must open the link again. Revoking a share cannot recall a downloaded copy.

Comments and text uploads hold up to 4,096 characters. The server scans a dropped file only up to 16 MiB and refuses a larger one. [upload.ts](src/features/share/atoms/upload.ts) resumes a paused upload from its checkpoint.

The [sharing service](../../core/sharing/README.md) checks every grant on the server. When the edge starts, [Render.ts](../../scripts/web/Render.ts) fills the page's title and Open Graph tags from the installation's branding. They never name the shared item.

## Code

The app is one screen with no router. [ShareScreen.tsx](src/features/share/screens/ShareScreen.tsx) renders the state that [useShareState.ts](src/features/share/hooks/useShareState.ts) derives. [shareState.ts](src/features/share/model/shareState.ts) names each screen state. The [atoms](src/features/share/atoms) hold the requests, and [shareRuntime.ts](src/features/share/atoms/shareRuntime.ts) is the transport: same origin, no HTTP cache and no redirects.

## Preview

```sh
pnpm preview:share
```

Open [localhost:4003/?preview](http://localhost:4003/?preview). The scenarios are `file`, `document`, `drop` and `expired`, for example [?preview=drop](http://localhost:4003/?preview=drop). Press Ctrl+. or Cmd+. to open the preview panel and switch scenarios or simulate changes. The preview serves `ShareApi` inside the page from [src/preview](src/preview) and never calls a live service. Downloads use sample text, and uploads and comments stay in the browser.

Preview opens only on `localhost` and `*.localhost`. Release builds leave the preview bundle out unless `WEB_PREVIEW=1`. For the real flow, issue a link on a disposable `pnpm dev` stack and open it in a separate browser profile.

## Test

```sh
pnpm exec vitest run apps/share/test
pnpm test:browser Share.spec.ts
```

The unit tests run in the root `apps` Vitest project and cover the screen states, download names and the preview fixtures, routes and actions. [Share.spec.ts](../e2e/specs/Share.spec.ts) redeems a link and resumes an upload in the preview.
