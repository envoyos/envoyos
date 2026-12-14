# Application boundaries

Create a separate project with `envoyos create app journal`. The [starter guide](standalone.md) covers running, testing and packaging it. The host verifies a [signed application release](../operations/applications.md) before installation.

## What runs where

- The app serves its web interface and API on its own origin. It owns its PostgreSQL database, migrations, worker processes and backup plan.
- The host owns sign-in, grants, deployment records and service credentials. Keep the installation credential on the app server. Authorize every request, including requests from a previously signed-in browser.
- Use the [SDK manifest](../../packages/sdk/src/Application.ts) for jobs, events, MCP tools, notifications, Telegram commands and model roles. The manifest format and application version are independent.
- Declare the smallest set of required grants. Keep optional features usable in a disabled state. A job needs its own capability list and a live lease. Use a stable operation key when retrying work.

## Model access

Declare each role and its modes. Grant `intelligence.use`, assign a profile in Console and check the profile's allowed privacy classes. Keep provider credentials and budgets in Console.

Use `Intelligence.usage(role, days)` to inspect the assignment and usage windows. For multi-step operations pass the same profile and revision as `assignment` on every prompt. If the owner changes the assignment, refresh before starting a new turn. Treat streamed text and tool proposals as provisional until completion. A null cost is unsettled.

The complete JSON request to either installed endpoint must fit in 8 MiB. Encode at most one JPEG, PNG or WebP image within the [prompt schema](../../packages/sdk/src/Intelligence.ts) limits. A worker can stream within its lease when the signed job and the assigned role permit it.
