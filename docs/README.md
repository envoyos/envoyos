# EnvoyOS guides

Choose the task that matches your installation. Run `pnpm` commands in a source checkout. Run `envoyos` in the installation directory created by the signed installer.

## Set up a workspace

| Task                                      | Start here                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Ask an agent to set up a VPS              | [Setup skill](../SKILLS.md)                                                                                                        |
| Install a published release or add an app | [Verify the download](operations/publishing.md#verify-the-first-download), then [install with envoyos](operations/installation.md) |
| Build from source on a server             | [Provision a Linux host](operations/host.md), then [start the private runtime](operations/release.md#private-runtime)              |
| Develop locally                           | [Local workspace](development/README.md) or [UI previews](development/README.md#screen-previews)                                   |
| Sign in for the first time                | [Owner enrollment and recovery codes](platform/identity.md#enroll-the-owner)                                                       |

## Configure the installation

Keep deployment settings and branding in [environment files](operations/installation.md#configure-the-installation). Use [Console](operations/console.md) for accounts, grants, budgets and application preferences. Keep the Home domain stable after enrollment.

- [Set browser defaults](operations/appearance-settings.md) for Home, Console and Share.
- [Tune request limits](operations/request-settings.md), [background execution](operations/execution-settings.md) and [log volume](operations/monitoring.md).
- [Configure host infrastructure](operations/infrastructure-settings.md).
- [Choose providers](platform/infrastructure.md) for delivery, cache, secrets, search and other services.
- [Set up object storage](platform/storage.md) and [decide how to process files](platform/processing.md).
- [Configure search and settings](platform/workspace.md). Check [database roles and migrations](platform/database.md) before changing a schema.
- [Grant model access](intelligence/ai.md), [define an agent](intelligence/agents.md) or [connect an MCP client](intelligence/mcp.md).

## Run and recover services

| Situation                   | Guide                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requests fail or get slower | [Monitoring](operations/monitoring.md), [traces](operations/tracing.md), [errors](operations/errors.md) and [incident response](operations/incidents/README.md)                                   |
| A job stalls                | [Inspect runs](execution/workflows.md), [check the engine](execution/engine.md) and [check worker enrollment](execution/workers.md)                                                               |
| An update is available      | [Update with envoyos](operations/installation.md#updates-and-apps) or [review manual runtime compatibility](operations/release.md#private-runtime)                                                |
| You need off-host recovery  | [Back up PostgreSQL](operations/postgres-backup.md), [capture the matching files](operations/object-backup.md) and [rehearse on another host](operations/recovery.md#rehearse-on-another-machine) |
| The host is lost            | [Restore a joint checkpoint](operations/recovery.md#restore-for-real) and [review the isolated installation](operations/quarantine.md)                                                            |

An [envoyos backup](operations/installation.md#recovery) covers the local PostgreSQL cluster. Store a separate off-host copy of the installation directory and object versions. The joint recovery runbook requires its own archive configuration.

## Build an application

1. [Build an independent app](development/standalone.md) and [install its signed release](operations/applications.md). Review [app boundaries](development/applications.md) before choosing grants.
2. [Connect accounts](connections/integrations.md) and [choose provider operations](connections/providers.md). See [developer accounts](connections/developer-providers.md) and [Resend and Anthropic](connections/communication-providers.md) for permissions.
3. [Handle webhooks](connections/webhooks.md), [publish events](execution/events.md), [schedule work](execution/scheduling.md) and [notify the owner](execution/notifications.md).
4. [Add model context and tools](intelligence/README.md) when the app needs them.
5. [Check the change](development/ci.md). Maintainers can [rehearse static routing](operations/release.md) before [publishing a signed release](operations/publishing.md).
