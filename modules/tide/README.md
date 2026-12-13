# Tide

Tide helps an owner review activity across X accounts, prepare replies, and plan posts. The browser extension captures what X loads. You choose what to publish on X.

## Try Tide

Run `pnpm preview:tide` at the repository root. Open the [sample workspace](http://localhost:4005/?preview) or the [empty account](http://localhost:4005/?preview=newPerson). Preview changes stay in the tab.

## Enable Tide on an installation

1. Configure DNS and HTTPS for the Tide host. The default is `tide.<domain>`. Set `TIDE_SUBDOMAIN` and `TIDE_NAME` in `env/tide.env` to change the hostname label and display name.
2. On a [managed installation](../../docs/operations/installation.md), run `personal-os apps enable tide`. For a new installation, set `OS_APPS=tide` before deploying.
3. Sign in at `/auth`. Open Tide and add the X handles you track in **Settings**. [Pair the extension](extension/README.md) to collect activity.
4. For AI features, connect a provider in Console. Assign model profiles to drafting or classification in **Model access**. Both roles require structured output. Drafting also uses vision, tools, and streaming. Set [spending limits](../../docs/intelligence/ai.md) in Console. You can keep AI off.
5. For chat notifications, configure the [Telegram bot](../../docs/execution/notifications.md) and link it in Tide. For external tools, issue a [scoped MCP client](../../docs/intelligence/mcp.md) in Console.

## Keep data recoverable

Back up PostgreSQL and the `products/tide/` object prefix together. Allow signed GET, HEAD, and PUT requests with `Content-Type` from the exact Tide web origin. Set the app storage quota in Console. Pending uploads and stored media both count.

Keep `TIDE_AUDIT_IP_SALT` stable and private. Match `TIDE_TRUSTED_PROXY_HOPS` to your proxy chain. It defaults to one. `TIDE_LIMIT_ACCOUNTS_PER_USER` defaults to ten. Set `TIDE_SCHEDULES_ENABLED=false` to pause periodic sweeps. On a managed installation run `personal-os config plan` and `personal-os config apply` after editing settings.

## Work on Tide

The [web app](web/README.md) and [extension](extension/README.md) use the [domain contracts](domain/README.md). The [server](server/README.md) runs in the platform. The [X parser](x/README.md) reads captures. The [component library](ui/README.md) has a separate [catalog](uikit/README.md).
