---
"@envoyos/runtime": patch
"@envoyos/protocol": minor
"@envoyos/api": minor
---

The `effect` peer range of `@envoyos/runtime` is now `>=4.2.1 <4.3.0`, like the SDK, so an app on a later 4.2 patch installs without a peer conflict.

Protocol exports that shared a name across modules now carry domain names. Rename imports: `Mcp.registration` to `mcpRegistration`, `Notifications.registration` to `destinationRegistration`, `Webhooks.registration` to `webhookRegistration`, `Recovery.summary` to `recoverySummary`, `Telemetry.summary` to `panelSummary`, `Telemetry.notification` to `alertNotification` and `AI.installation` to `modelSetup`. A `description` read from a source `<meta>` tag is no longer escaped twice.

The `@envoyos/api` group exports match their group names: `Workflows.operations` is now `execution` and `Workspace.maintenance` is now `workspaceMaintenance`.
