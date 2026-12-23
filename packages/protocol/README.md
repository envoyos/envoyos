# @envoyos/protocol

The wire schemas that Core, the host and the first-party apps share: identity, sharing, domains, integrations, AI, automation, telemetry, recovery, updates, wallpapers and widgets. Each module holds the Effect schemas both sides of one exchange decode, plus the small pure functions that belong to them, such as archive readers and the security policy strings.

The package is private and never published. Independent apps use [`@envoyos/sdk`](../sdk/README.md) instead. A schema an app must see belongs in the SDK, and a protocol module may import the SDK but never the reverse.

## Modules

Import a module by its file name. The `./*` export maps `@envoyos/protocol/<Name>` to `src/<Name>.ts`, including the `ai/` folder, for example `@envoyos/protocol/ai/Profiles`. There is no root import. The modules are browser-safe: none imports a Node.js built-in.

- [Application.ts](src/Application.ts), [Installation.ts](src/Installation.ts) and [InstallationConfig.ts](src/InstallationConfig.ts): app descriptors, installation state and the host's commands, and the deployment settings the API and the edge read at start.
- [Branding.ts](src/Branding.ts) and [Metadata.ts](src/Metadata.ts): the public deployment identity and the document and web manifest rendered from it. Only fields declared in `Branding` reach a browser.
- [Identity.ts](src/Identity.ts), [IdentityDevices.ts](src/IdentityDevices.ts) and [IdentityInvitations.ts](src/IdentityInvitations.ts): sign-in ceremonies, device pairing and guest invitations on the Home origin.
- [Sharing.ts](src/Sharing.ts): share creation and redemption, used by Console, Share and the server.
- [Automation.ts](src/Automation.ts), [Events.ts](src/Events.ts) and [Workflows.ts](src/Workflows.ts): automation rules, event delivery and job runs.
- [Integrations.ts](src/Integrations.ts), [OpenApi.ts](src/OpenApi.ts), [OpenApiRoutes.ts](src/OpenApiRoutes.ts), [OpenApiOAuth.ts](src/OpenApiOAuth.ts), [ToolSources.ts](src/ToolSources.ts) and [Webhooks.ts](src/Webhooks.ts): connections, imported APIs, tool releases and signed webhook relays.
- [ai/](src/ai) and [AIBudgets.ts](src/AIBudgets.ts): model profiles, the price catalog, generation, embeddings, provider keys and budgets. Amounts are microdollars.
- [Agent.ts](src/Agent.ts), [Agents.ts](src/Agents.ts), [Library.ts](src/Library.ts), [Knowledge.ts](src/Knowledge.ts) and [Mcp.ts](src/Mcp.ts): agent definitions, the host agent's requests, instructions, memories, retrieval and MCP clients.
- [Notifications.ts](src/Notifications.ts): alerts, destinations, routing and the web push payload.
- [Telemetry.ts](src/Telemetry.ts), [BrowserTelemetry.ts](src/BrowserTelemetry.ts) and [DiagnosticsHost.ts](src/DiagnosticsHost.ts): operator queries, browser measurements and project diagnostics.
- [Recovery.ts](src/Recovery.ts), [RecoveryKit.ts](src/RecoveryKit.ts), [AppPoints.ts](src/AppPoints.ts), [AppRestore.ts](src/AppRestore.ts), [Retention.ts](src/Retention.ts) and [Updates.ts](src/Updates.ts): backups, recovery kits, app restore points, retention policy and signed updates.
- [Domains.ts](src/Domains.ts), [HostProviders.ts](src/HostProviders.ts), [Operator.ts](src/Operator.ts) and [SecurityPolicy.ts](src/SecurityPolicy.ts): routing plans, host provider changes, the operator's failure envelope and the response security policies the edge and the server send.
- [Wallpaper.ts](src/Wallpaper.ts), [WallpaperScene.ts](src/WallpaperScene.ts), [WallpaperArchive.ts](src/WallpaperArchive.ts), [WallpaperFrame.ts](src/WallpaperFrame.ts), [WidgetArchive.ts](src/WidgetArchive.ts), [WidgetDesign.ts](src/WidgetDesign.ts) and [AsyncArchive.ts](src/AsyncArchive.ts): Home's wallpapers and HTML widgets. `AsyncArchive` reads a ZIP in a module worker. The archive readers never turn a package path into a file system path.
- [Identifiers.ts](src/Identifiers.ts), [Version.ts](src/Version.ts), [CommaList.ts](src/CommaList.ts) and [Filters.ts](src/Filters.ts): reserved names, the platform release, comma-separated inputs and the filter suggestion contract.

The functions in [inline/](src/inline) run inside another document, so each one references nothing outside its own body. `WallpaperFrame` and `Metadata` serialize them with their source text.

## Test

```sh
pnpm vitest run packages/protocol
```

The server's own tests cover the schemas it decodes, for example [Applications.test.ts](../../apps/server/test/unit/Applications.test.ts) for host conflicts and escaping in the rendered metadata.

## Dependents

`@envoyos/api`, `@envoyos/telemetry-browser`, the `core/*` packages, `apps/server`, `apps/host`, `apps/cli`, Console, Home, Share, the UI kit app and `scripts`.
