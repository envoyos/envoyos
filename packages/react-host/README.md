# Host React components

Home, Console and the internal fixtures use this private package for account preferences, owner identity, uploads and installation-specific controls. Independent apps use [the React runtime](../react/README.md).

Mount `Preferences` inside the authenticated registry. It reads settings through the host client and reapplies changed keys after a revision conflict. In preview it stores choices in the browser tab. Use `IdentityMark` for the configured logo and pass only authorized destinations to `Launcher`. Its `dialog` ref exposes `LauncherHandle` with `showModal()`, `close()` and `open`.

Run `pnpm exec vitest run packages/react-host` to check preference updates and invalidation.
