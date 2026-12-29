# @envoyos/preview

## 0.1.0-beta.6

### Patch Changes

- @envoyos/react@0.1.0-beta.6
  - @envoyos/sdk@0.1.0-beta.6
  - @envoyos/ui@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- Updated dependencies [d06d015]
  - @envoyos/ui@0.1.0-beta.5
  - @envoyos/react@0.1.0-beta.5
  - @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- @envoyos/react@0.1.0-beta.4
  - @envoyos/sdk@0.1.0-beta.4
  - @envoyos/ui@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- 3e2e166: New package. `@envoyos/preview` runs an EnvoyOS app in the browser with no server. It serves the app's real `HttpApi` from inside the page against a simulated world, so features read the same atoms in preview and live. Apps made with `envoyos create app` include a preview in `web/src/preview/` and its checks in `test/Preview.test.ts`.
  
  - `Store` holds the world and a log of actions that replays on reload: `layer`, `defineAction`, `change`, `act` and `read`. A saved action that no longer applies is dropped with a warning.
  - `Transport.layer(Api, server)` serves the API as an in-page `fetch` that never calls the network. `Transport.unsimulated` marks an endpoint the preview does not cover.
  - `Live.source` simulates the live stream. Set it as `liveSourceAtom` from `@envoyos/react/Live`.
  - `Settings` and `Network` set network modes per API area (`normal`, `slow`, `loading`, `error`, `offline`, `denied`), live, passkey and session modes, kept per scenario.
  - `Passkeys` is a software WebAuthn authenticator. `Providers.provide` registers a fake provider app for `Apps.call`, reference resolution, `Events.read` and `Search.query`. A call to a provider with no fake fails with `UnregisteredProvider`.
  - `Activation` switches scenarios with `switchTo` and `leave`.
  - `Panel`, `PanelAtoms`, `PanelSections`, `PanelControls` and `Pages` build the control panel, opened from its corner pill or with Cmd+. or Ctrl+. Its styles are `@envoyos/preview/panel.css`.
  - `Testing.checkFixtures`, `checkRoutes` and `checkReplay` encode each fixture through its endpoint, load every page of every scenario, and replay the saved log.
  - `previewBundle({ entry, plugins })` from `@envoyos/preview/Vite` builds the preview as a separate bundle the page imports on demand.
- ffb2d15: `previewBundle` now leaves the preview out of `production` builds, so a release ships no `assets/preview-*` files. Build with `vite build --mode preview` (or any mode but `production`) to include it. Without it, the page's import of the preview entry fails with an error that names the missing mode.
- 505cd26: `Providers.layer` takes optional `links`, so a preview can show the link rules: a call with no link, or a paused or revoked one, fails with `ServiceError` `Denied`, and a link that asks, or an operation marked `approval: "always"`, holds the run in `waiting_approval` until it is cancelled.

### Patch Changes

- 610cd3d: `PanelAtoms.connect` no longer needs a `Passkeys` authenticator. An app no passkey ceremony reaches can leave it out, and the panel then lists no passkeys.
- 77c54b3: `Testing.checkRoutes` opens a page without a `session` as the scenario's starting session, so a guest page no longer turns every later page into a guest page.
- 208784b: `Providers` events reads fail with `ServiceError` `Invalid` for a cursor they never gave, instead of starting the feed over.
- d6bd5cd: `vite` is now an optional peer dependency of `@envoyos/preview`, since only `@envoyos/preview/Vite` needs it.
- Updated dependencies [33b261d]
- Updated dependencies [e019aab]
- Updated dependencies [e019aab]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [0f3eb04]
- Updated dependencies [0f3eb04]
- Updated dependencies [0f3eb04]
- Updated dependencies [7182f2b]
- Updated dependencies [ef9fe72]
- Updated dependencies [1ea5f24]
- Updated dependencies [eff84d8]
- Updated dependencies [0132a93]
- Updated dependencies [d0c41c4]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
- Updated dependencies [7610457]
- Updated dependencies [65b7d23]
- Updated dependencies [60e5d29]
- Updated dependencies [75f3845]
  - @envoyos/sdk@0.1.0-beta.3
  - @envoyos/react@0.1.0-beta.3
  - @envoyos/ui@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- Updated dependencies
  - @envoyos/react@0.1.0-beta.2
  - @envoyos/ui@0.1.0-beta.2
  - @envoyos/sdk@0.1.0-beta.2
