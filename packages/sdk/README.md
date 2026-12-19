# Application SDK

Declare an application once in `app.ts`. Import the same declaration from the server and browser. The SDK uses Effect 4.2.1 as a peer.

```ts
import { Application, discover } from "@envoyos/sdk/Application"

const app = Application.make({
  id: "journal",
  profile: "data",
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
  name: "Journal",
  version: "1.0.0",
  description: "Private notes",
  surfaces: ["web", "api"],
  desktop: {
    shortcuts: [{ id: "entries", name: "Entries", path: "/entries?sort=new" }],
    commands: [{ id: "new", name: "New entry", path: "/new" }],
    widgets: [{ id: "drafts", name: "Drafts", text: "Resume writing", path: "/drafts" }]
  },
  intelligence: [{ role: "summary", title: "Summarize", modes: ["text"], streaming: false, tools: false }],
  capabilities: { required: [], optional: ["intelligence.use"] }
})

const generation = discover(app, "intelligence.use", "summary")
```

Installed route middleware supplies `Discovery` from `@envoyos/sdk/Capability`. Use the testing layer for local examples. Keep editing available when generation is disabled, unconfigured, denied, expired, unavailable or over quota. Enforce grants on the server for each operation. See the [service matrix](../../docs/platform/application-services.md).

Use `Client.session(baseUrl)` from `@envoyos/sdk/Client` with FetchHttpClient.layer and a trusted app API prefix. It sends cookies. Keep the returned CSRF proof in memory. The Session, Branding and Live modules define shared wire formats. Errors holds the typed HTTP failures every endpoint declares, each with its status. Identifiers validates application and model names.

These contracts are experimental. The workspace tests local archives before publication.

Use `@envoyos/sdk/Sync` for cursors, mutations, tombstones and conflicts. `@envoyos/sdk/Portability` defines the versioned archive, checksummed objects and import report. Use immutable resource references for relationships. A reference conveys identity only. Apps must independently authorize each operation.

## Compatibility

The SDK needs `effect` `>=4.2.1 <4.3.0`. Effect minor releases can change `Schema` and `Context` identities, so the range allows patch releases only. `pnpm test:consumer` installs the packed SDK against the tested patches.

Every installed exchange and worker command carries `protocol: 1`, the `Installation.protocol` constant. The host reads `protocol` first and answers `Unsupported` with the versions it supports for any other value. A new capability, a removed field or a changed meaning bumps `protocol`. So does any change that an SDK built against the previous version could not decode.

A change that rejects input the SDK accepted before, removes an export or changes a service signature is breaking. EnvoyOS is in beta: a beta release may break the SDK, and the changelog lists each break.

## Signed profiles

Choose an explicit profile for new releases independently of styling. Older releases without one require an API and always run as servers. The manifest and release bind the profile to the image digest.

- `static` serves only the web surface. Leave both capability lists empty. Omit the database, settings and server declarations. Static tools have no issuer session.
- `data` requires an API and signed database reservations. Add the web surface for a browser UI. Set the minimum above the total listener and workflow reservations.
- `background` adds the worker surface, at least one job and the `jobs.run` grant. Declare the capabilities each job uses.

An installation cannot switch between static and server profiles. The issuer derives the login callback from the approved origin and `/auth/callback`. The manifest accepts no callback override. Keep server runtime imports out of browser code. Use `OperationId` from `@envoyos/sdk/Identifiers` to validate a UUID created once per mutation. Save the ID with its payload and retry the pair unchanged.

## Desktop links and widgets

Web apps can add up to 16 shortcuts, 16 commands and 8 widgets to the signed manifest. Each list is optional. Keep each ID stable and unique within its list. Use up to 64 lowercase letters, digits, underscores or hyphens, starting with a letter.

Home resolves each path from the installation’s registered origin. Start paths with a single slash. Encode spaces. A command opens a page, so the destination app must check permissions and confirm any write.

Each `DesktopWidget` in `@envoyos/sdk/Application` has an `id`, `name` and `path`. Choose a `kind` to tell Home how to render it.

| Kind              | Fields                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| `text` or omitted | `text` up to 256 characters                                               |
| `metric`          | `value` and an optional `caption`                                         |
| `trend`           | Metric fields and `points` with 2 to 64 finite numbers, oldest first      |
| `list`            | `rows` with 1 to 6 pairs of `label` and `value`                           |
| `shortcuts`       | `links` with 1 to 6 shortcuts, each with a unique `id`, `name` and `path` |

For these static kinds, values are strings up to 64 characters. Names, captions and labels allow 128 characters. Keep widget content public. Home renders the signed release snapshot until the app updates. Link to an authenticated page for live or private information.

```ts
import type { DesktopWidget } from "@envoyos/sdk/Application"

const capture = {
  id: "capture",
  name: "Quick capture",
  path: "/new",
  kind: "shortcuts",
  links: [
    { id: "note", name: "New note", path: "/new?type=note" },
    { id: "task", name: "New task", path: "/new?type=task" }
  ]
} satisfies DesktopWidget
```

### Live widgets

Use `kind: "live"` for a custom layout. The signed layout is public. Home shows it in the gallery without starting a worker. Each block has a stable ID. Set `parent` to an earlier stack, row, grid or overlay. Set `show` to restrict a block to certain sizes. Use up to 48 blocks, four levels of nesting and 65,536 JSON characters. Images must be embedded PNG, JPEG, WebP or AVIF data URLs.

```ts
import { make } from "@envoyos/sdk/Jobs"
import { type Definition, Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"

const goal = {
  kind: "live",
  id: "goal",
  name: "Writing goal",
  path: "/today",
  sizes: ["2x2", "2x1"],
  settings: [{ id: "notebook", label: "Notebook", options: ["Personal", "Travel"] }],
  layout: [
    { id: "pace", kind: "text", text: "350 of 500 words" },
    { id: "goal", kind: "progress", text: "Daily goal", value: 70, show: ["2x2"] },
    { id: "done", kind: "checkbox", text: "Wrote today", action: "complete" }
  ],
  provider: "journal.goal",
  actions: [{ id: "complete", label: "Wrote today", job: "journal.complete" }]
} satisfies Definition

const jobs = ["journal.goal", "journal.complete"].map((name) =>
  make({ name, version: 1, input: WidgetInput, output: Snapshot, timeout: 10000, attempts: 1, concurrency: 1 })
)
```

Add `goal` to `desktop.widgets`. For live values, declare the on-demand jobs in a background app with `jobs.run`. The owner’s Home session submits the selected settings and widget ID. A read has no `action` and must have no side effects. Controls send `action: { id, value }` with a boolean, number or string. Check permissions and input in the worker. Keep secrets out of job history.

Return a complete snapshot from both jobs, for example `{ values: { pace: "500 of 500 words", goal: 100, done: true } }`. Omitted blocks use their signed defaults. Use number arrays for charts and heatmaps. The first size and first option are defaults. Identical active tiles share reads within one signed-in Home session. Home refreshes every five minutes by default (`refreshSeconds` accepts 30 to 86,400). Publishing an app event also signals Home to refresh the installation. The signal carries no record fields. Home waits about 20 seconds for a response. A timed-out job can still finish, so check the app before repeating a write.

## Shared services

Declare roles in the manifest's `intelligence` array. Give each role a title, one or more modes (`text`, `structured`, `embedding`) and explicit `streaming` and `tools` flags. Request `intelligence.use` and any required connection or agent capabilities. Put optional features in `capabilities.optional` so the app can start without a provider.

- Use `Intelligence` from `@envoyos/sdk/Intelligence` for estimates, generation, streaming and embeddings. The same module exports `generateObject`, `embedMany`, `evaluate` and a deterministic `testLayer`.
- Use `Connections` from `@envoyos/sdk/Connections` to list bindings, preview the target and fields, then execute against the reviewed revision. A pending or unknown receipt needs follow-up.
- Use `Agents` from `@envoyos/sdk/Agents` to review definitions, submit a task, inspect its steps or cancel it.

Handle `ServiceError.reason` at the feature boundary. When present, `constraint` identifies the limit that blocked the request.

## Application measurements

The `Operation` and `Measurement` schemas in `@envoyos/sdk/Telemetry` define fixed operation names, elapsed milliseconds and outcomes. Request the optional `telemetry.emit` capability. The issuer supplies installation identity and accepts up to 240 measurements per installation per minute per process. Never send document contents or error messages.

## Job contracts

Call `make` from `@envoyos/sdk/Jobs` for each manifest job. Supply a namespaced name, positive integer version, Effect input and output schemas, timeout in milliseconds (1,000–86,400,000), total attempts (1–10) and concurrency (1–32). Request `jobs.run` and declare every extra job capability in the manifest. The issuer imports each JSON Schema before accepting work. Use simple structured fields. The importer rejects patterns and unsupported constraints. Validate domain rules again inside the worker.

## Installed integrations

Declare [event fields](../../docs/execution/events.md#publish-from-an-app), [MCP tools](../../docs/intelligence/mcp.md#expose-an-installed-tool), [notification categories and Telegram commands](../../docs/execution/notifications.md) in the signed manifest. Request the matching capabilities. Each command and tool selects a declared job. Keep the authorization for each entry point in that job’s capability list.

## Open a signed-in app

Use the same schema on both sides of your app's own endpoint. The server checks the current session and grants before returning display settings or product information. Set `Cache-Control: private, no-store`. The browser can start this request while the app loads.

```ts
import { bootstrap } from "@envoyos/sdk/Client"
import { bootstrapSchema } from "@envoyos/sdk/Session"
import { Schema } from "effect"

const Journal = bootstrapSchema(Schema.Struct({ entries: Schema.Int }))
const open = bootstrap(Journal, "/api/bootstrap")
```

Run `open` at the browser boundary with `FetchHttpClient.layer`. To reuse a request the page started while it loaded, pass it as the third argument, an `Effect` of the `Response` or `null`. On `null`, `bootstrap` fetches the URL itself. A body that does not match the schema fails with `StaleRelease`, and a network failure or a 10-second timeout fails with `Unavailable`. Expect version 1, `actor`, `csrf`, `installation`, `grants`, `revision` and `display` with its own revision and values. The optional `summary` can hold up to 8 KiB of JSON. Keep the proof in memory and replace the registry when the session changes. Only `Unauthorized` calls for sign-in. Show a refusal for `Forbidden`, offer reload for `StaleRelease` and retry for `Unavailable`.
