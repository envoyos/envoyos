# Use Console

Sign in as the owner on the Console host. For development, use the HTTPS address printed by `pnpm dev`, including the port. Press Cmd+K or Ctrl+K to find pages, apps, favorites and loaded records. Use the star to save a page, app, workflow or filtered view to Favorites. A saved log search includes the search text.

The sidebar opens each section. Use the tabs above the content to switch pages. Each page keeps its own URL.

- **Inbox** shows all messages, unread messages, approvals and alerts. The sidebar badge counts all unread messages. **Activity** opens as a timeline.
- **Applications** includes deployments, machines and resources. Select an app for its deployment history, logs, resources, AI usage and settings.
- **Automations** includes workflows, runs, schedules, queues and events.
- **Intelligence** opens Providers when the list is empty. Otherwise it opens Usage. In Profiles, search by model ID, app or role. Use Display options to show pricing, token limits, assignments and modes. Open Model access under Profiles and agent runs under Agents. MCP has its own tab.
- **Data** opens PostgreSQL. Select a managed app to see its database size. Connection counts describe the shared server. In **Uploads**, search by file, app or processor. Select **Needs attention** to see retries, failures and rejected jobs.
- **Connections** includes accounts, app access, operations, requests and webhooks.
- **Observability** opens Logs. Logs, Traces, Metrics and Errors share the application filter and time range. Select a bar in Logs or Traces to narrow the list by local time. Filter failed traces by operation in **Errors**. **Alerts** lists active incidents. Open **Incidents** to include silenced and resolved ones.
- In **Metrics**, choose **Workspace** for overall traffic, background jobs and monitoring delivery. Choose **System** or an app for its traffic and sampled activity. The application filter can compare several apps. [App panels](../development/applications.md#dashboard-panels) appear when you choose one app.

Open **Settings** at the bottom of the sidebar for workspace preferences, domains, notifications, access, services, updates and the audit log. Select the back arrow to return to your previous page. Drag the sidebar edge left to hide it or drag from the left edge to reopen it. Press Cmd+B or Ctrl+B to toggle the sidebar.

In **Services**, search by provider, service or app. Select **Needs attention** to see failed checks. **Configured** means the settings are saved and the connection is untested. Select **Service settings** to review changes.

In **Updates**, review the available release and database changes before installing. To schedule it, choose a maintenance hour and time zone. Cancel any scheduled update before rolling back. Select an installed app to check its own release.

Overview shows system health, resources, database, workflows, storage and errors. The cards below show registered apps, AI spend, the last verified backup and open incidents. Open **Activity** for recent changes or **Automations → Runs** for execution history.

Expand **Setup checklist** on Overview to review services and backups or open the setup guide.

Access lists and the audit log open with the newest 50 records. Select **Next page** to see older entries. The inventory API accepts the last record’s ID as `before` and uses it to resolve ties at the same millisecond.

Most collections open in Table unless you saved a different layout. In Display options, choose Board or Timeline where available, or restore the default layout. On Runs and Queues, select a status above the table to filter jobs. Counts include all loaded jobs.

In **Members**, expand a guest to check permissions or copy their ID. In **Sharing**, filter by status to find links that have reached their visit limit. Open a worker in **Devices** to see its capacity and recent jobs. Search **Credentials** by service, purpose or the name of a linked account.

Use the theme switch in the sidebar to follow your system or choose light or dark mode. Open **Settings → Domains** to copy hostnames or review a change. Without an installation agent, you can still copy workspace and available app addresses. Preview simulates DNS and HTTPS checks without asking for tokens, opening another site or changing live addresses. Test notifications stay in the preview inbox.

For local examples, run `pnpm preview:console` and open `http://localhost:4004/runs?preview`. Try `?preview=offline` or use `?preview=partial` to see settings without an installation agent. Preview changes stay in the tab. The Home preview runs at `http://localhost:4001/?preview` with `pnpm preview:home`.

Home reads a personal summary from `/system/home`. Use Customize to reorder or hide sections. Signed-in preferences follow the owner account. Home keeps pending edits on this browser until the server acknowledges them. If saving fails, choose **Retry** while signed in as the same owner. Returning to Home refreshes the summary.

Serve the Console build only on the private operator host. The development edge config does not provision production DNS or private access.

## Inspect a deployment

Sign in with the system owner session. Scalar lists the operator queries under `/docs` on the API host. Each request reads a fixed set of fields. The server accepts no raw PromQL, LogQL, TraceQL or APL.

## Read a panel

Send `GET /system/telemetry/<panel>?since=15m`. Choose `5m`, `15m`, `1h`, `6h` or `24h`. The default is `15m`.

| Panels                                                                                               | Source                                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `overview`, `applications`, `authentication`, `browser`, `cache`, `errors`, `telemetry`              | Prometheus or the server's process counters |
| `infrastructure`, `health`                                                                           | Prometheus and its scrape targets           |
| `database`, `workflows`, `events`, `storage`, `integrations`, `notifications`, `ai`, `agents`, `mcp` | PostgreSQL                                  |

Check `scope`, `from`, `to`, `collectedAt` and `freshness` before displaying a value. Times are Unix milliseconds. A missing source returns `unavailable`. A missing or overdue heartbeat marks exported server metrics `stale`. The `dashboard` field identifies a private Grafana dashboard.

- `installation` reports current database state. AI spending uses the selected interval. The budget percentage covers the most consumed active spending window, including outstanding reservations. Database utilization measures client connections against the PostgreSQL connection limit. Storage sums the bytes of active object versions.
- `prometheus` reads the configured time series. The server gives the query a two-second deadline. A failed connection leaves the panel unavailable.
- `process` applies when `PROMETHEUS_URL` is absent. The API then reports cumulative counters for its own process from startup, including in the compact Axiom deployment. They reset on restart. A separate CLI process cannot see the API process's local counters.

## Follow a failed operation

1. Read `GET /system/telemetry/logs?app=alpha&level=error&since=1h`. Omit the app to see all applications. Levels are `info`, `warning` and `error`. The response contains metadata only.
2. Follow a trace ID with `GET /system/telemetry/traces/:id`. Each row includes the span ID, parent ID, operation, duration and outcome. The optional `database` object reports the query count, total and longest time in milliseconds, and failure count.
3. Console shows recent traces by default and skips unmatched browser preflight requests. Filter by application with `GET /system/telemetry/traces?mode=all&app=studio`. To find other affected operations, use `GET /system/telemetry/traces?mode=failures` or `mode=slow`. A slow span takes at least one second.

Search returns up to 100 results. A trace lookup covers up to 24 hours and 500 spans. Each backend response has a 2 MiB limit and a three-second request deadline.

The private Compose profile sets `LOKI_URL`, `TEMPO_URL` and `PROMETHEUS_URL` on the server. Keep those origins on the private network.

For hosted log and trace reads, give the server a separate read-only `AXIOM_READ_TOKEN`. Grant query access only to `AXIOM_LOGS` and `AXIOM_TRACES`. Use the dataset's [Axiom edge domain](https://axiom.co/docs/restapi/introduction) in `AXIOM_DOMAIN`. The adapter accepts `us-east-1.aws.edge.axiom.co` and `eu-central-1.aws.edge.axiom.co`. It uses the [tabular query API](https://axiom.co/docs/restapi/query) and [OTLP trace fields](https://axiom.co/docs/query-data/traces). Each read consumes query allowance. The collector's ingest token stays outside the server.

## Handle an incident

Grafana posts to `http://server:8080/system/telemetry/webhook` with the shared bearer value `ALERT_TOKEN`. Use at least 32 random characters. Keep this route internal. One fingerprint and firing time identify an occurrence. Retries cannot reopen it after resolution.

Read the latest 100 incidents with `GET /system/telemetry/incidents` or outstanding alerts with `GET /system/telemetry/alerts`. Use `GET /system/incidents/:id` for details and the latest 100 notes.

Verify the owner session again before making changes. Send the system CSRF proof and browser origin with each POST.

| Action                    | Path                                | Body                              |
| ------------------------- | ----------------------------------- | --------------------------------- |
| Acknowledge               | `/system/incidents/:id/acknowledge` | None                              |
| Record a note             | `/system/incidents/:id/notes`       | `{"body":"Restarted the worker"}` |
| Hide the alert in Console | `/system/alerts/:id/silence`        | `{"minutes":30}`                  |
| Resolve                   | `/system/incidents/:id/resolve`     | None                              |

Set minutes to zero to end a silence early. The maximum is 1,440 minutes. History remains visible. For planned maintenance, silence delivery in Grafana and the external monitor separately. Console silences do not suppress independent notifications. Notes are plaintext in the operator database. Keep credentials out of them.

## Run the operator CLI

Use an enrolled installation and the server's database and monitoring configuration. Run from the repository root.

```sh
pnpm telemetry doctor
pnpm telemetry retention
pnpm metrics events
pnpm metrics workers
pnpm metrics ai --since 24h
pnpm logs search --app alpha --level error --since 1h
pnpm logs tail --follow
pnpm traces failures
pnpm traces slow
pnpm traces inspect <trace-id>
pnpm incidents list --active
pnpm incidents inspect <id>
pnpm incidents acknowledge <id>
pnpm incidents note <id> "Checked the worker"
pnpm incidents silence <id> --minutes 30
pnpm incidents resolve <id>
```

The retention command shows bundled defaults or directs you to Axiom's dataset settings. Confirm the deployed limits before relying on them.

Follow mode polls every five seconds. It counts repeat entries at the latest timestamp so new entries in the same millisecond still appear. A warning on standard error means the 100-record page may have omitted earlier entries. Narrow the filters or check the provider for gaps. Stop with Ctrl+C.

Use `telemetryClient(baseUrl, csrf)` for typed browser requests. For an indented [waterfall](tracing.md), run `pnpm traces inspect <trace-id> --tree`. JSON remains the default for scripts.

## Inspect recovery evidence

Use `recoveryClient(baseUrl, csrf)` for the owner-only [recovery endpoints](recovery.md#run-and-monitor-backups). Time fields on checkpoint records use Unix milliseconds. A negative measurement means unknown. Use the latest successful drill and the latest attempt together. Restore, release and credential review require an offline operator.

## Explore Console

Use the controls available on each collection.

- Press **F** to search fields and values. Select several values in a filter to match any of them. A record must match every active filter.
- Choose an operator to exclude matches. Select a value to edit it. **Save** keeps one filter set per page in your account. Reopen it from **Saved filters**.
- Use **Display options** to choose properties, grouping and order. Boards support nested groups, reversed columns and hidden empty columns. Timelines use a date field. Select **Dates** for a custom range.
- Logs and Traces keep selected applications in the URL. Traces can include both failed and slow requests. Press Escape to leave record details.

Opening an unread Inbox notification marks only that notification as read. Select the application to open it. Enable ID in Display options to open the linked record or copy the notification ID.

Use Customize sidebar beside the theme switch to show, hide or pin pages. Drag a handle or focus it and press Up or Down to reorder sections and pages. Restore defaults resets order, visibility and expanded sections while keeping favorites. Your account remembers open sections, pins, order, visibility, theme and whether the sidebar is open across devices. Preview changes last only in the preview tab.

Use **AI filter** to describe a filter. Review the proposed rules before replacing your current filters. The model receives your question and available field names. Calls use the system budget. In **Model access**, assign a structured output profile with at least 600 output tokens to the system's `console-filter` role.

## Inspect activity and resource use

Select a time bar to narrow the returned records. Median and P95 describe the returned sample. The Logs page supports a minimum severity. Select a trace to compare span timings. A link to `/traces/<id>?span=<span>` opens the selected span. Zoom in and select an operation for its timing and database summary. Filtering keeps the original time scale. Overview trends use successive readings for the active time window while the view stays mounted. Preview history is simulated.

Open an application at `/applications/<id>` to see its registration, recent runs, schedules and events. These panels filter the latest records available to the owner. Select a run or event to inspect it. In Queues, select **Oldest pending** to open the job that has waited longest. Edit worker limits and hours under **Application workers**. Use Cmd+K or Ctrl+K to search pages and loaded records.

In **Automations**, choose a trigger and add steps in order. Use **Add condition** to filter events and **Run limits** to change the daily cap. Choose **Dry run** before saving. Review pending approvals under **Recent runs**. Expand a run to see the step timeline and open its trace.

Open a deployment to see the release, copy the revision or review updates.

Machine inspection returns the latest 30 attempts scoped to the owner, application and worker. The server evaluates lease expiry. Job inputs and outputs stay out of this history.

Open a worker at `/machines/<id>` to see how many of its approved slots can accept work before active jobs and shared limits apply. Expand **Machine details** for its ID, reported capacity and capabilities. Select an attempt to open `/runs/<id>`, including runs outside recent history. The workflow link shows other recent runs and schedules. Open a schedule for its next run and history. Expand **Run policy** to check how missed runs are handled.

Resources shows the latest readings and their trends. Focus a reading’s info button for its source and update time. Use the row menu in Agents to see recent runs and in MCP to close sessions or revoke clients.

In **Usage**, select Spend, Requests or Tokens to update the daily chart and ranked breakdown. Days start at midnight UTC. Use **Filters** to narrow the results or **Group by** to compare applications, agents, roles, models or providers. Open **Details** for exact costs, token types, forecasts and the full table. Select **Review** below the chart to check a pending charge before confirming the provider’s final cost.

In **Budgets**, usage includes reservations. Expand a budget by name for exact amounts, alerts and the local reset time. Set daily, weekly and monthly [budgets](../intelligence/ai.md) in USD with up to six decimal places.

In **Model access**, choose an application and a profile for each role. Expand a role to see its budget, choose a fallback and manage processing permissions. Choose **Unassigned** and then **Revoke** to remove access.

In **MCP**, copy the server URL to your [OAuth client](../intelligence/mcp.md). Check its identity and select the items it can use. Clients that support OAuth refresh can renew access automatically.

Agent runs, app storage, accounts, app access, devices, incidents and webhooks have direct links. Keep the full URL when sharing a link to a paginated list. Preview links include the scenario. Status counts reflect the loaded records matching the current search and application or provider filters.

## Build and extend Console

Console and Home each use their own `vite.config.ts` for development and production. Run `pnpm --filter @envoyos/console build` or `pnpm --filter @envoyos/home build` for one app. The workspace build checks gzipped entry HTML, JavaScript and linked styles. The Home build includes the `/auth` route. See [the build checks](../../scripts/web/System.ts) for the compressed size limits. Each Console page has a file under `apps/console/src/routes/_app`. Nested routes live beside their parent page. The shared layout owns navigation and the signed-in session. Add the destination to `features/shell/model/pages.ts` for navigation and command search. Vite regenerates `routeTree.gen.ts` during development and builds. Commit the generated file so a clean checkout can type-check before Vite runs.

Provider artwork comes from [theSVG](https://thesvg.org/). Console serves local copies from `packages/ui/src/providers`.

## Application preferences

Mount `Preferences` inside the authenticated runtime boundary and use `usePreference` for durable UI choices. Use the list format for ordered IDs and JSON for structured options. Each surface stores one versioned JSON document (`version` and `values`) in `core.setting_overrides` under `ui.<surface>`. Console and Home use owner scope. Product apps use application scope. Writes check the revision and merge changed keys after conflicts. Keep credentials and temporary navigation state out of preferences.
