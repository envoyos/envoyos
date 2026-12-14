# Application SDK

Declare an application once in `app.ts`. Import the same declaration from the server and browser. The SDK uses Effect 4.2.1 as a peer.

```ts
import { Application, discover } from "@envoyos/sdk/Application"

const app = Application.make({
  id: "journal",
  name: "Journal",
  version: "1.0.0",
  description: "Private notes",
  capabilities: { required: [], optional: ["ai.generate"] }
})

const generation = discover(app, "ai.generate")
```

Provide `Discovery` from `@envoyos/sdk/Capability` to run this effect. Keep editing available when generation is unconfigured, denied, expired, unavailable or over quota. Enforce grants on the server for each operation.

Use `Client.session(baseUrl)` from `@envoyos/sdk/Client` with FetchHttpClient.layer and a trusted app API prefix. It sends cookies. Keep the returned CSRF proof in memory. The Session, Branding and Live modules define shared wire formats. Identifiers validates application and model names.

These contracts are experimental. The workspace tests local archives before publication.

Use `@envoyos/sdk/Sync` for cursors, mutations, tombstones and conflicts. `@envoyos/sdk/Portability` defines the versioned archive, checksummed objects and import report. Use immutable resource references for relationships. A reference conveys identity only. Apps must independently authorize each operation.

## Shared services

Declare roles in the manifest's `intelligence` array. Give each role a title, one or more modes (`text`, `structured`, `embedding`) and explicit `streaming` and `tools` flags. Request `intelligence.use` and any required connection or agent capabilities. Put optional features in `capabilities.optional` so the app can start without a provider.

- Use `Intelligence` from `@envoyos/sdk/Intelligence` for estimates, generation, streaming and embeddings. The same module exports `generateObject`, `embedMany`, `evaluate` and a deterministic `testLayer`.
- Use `Connections` from `@envoyos/sdk/Connections` to list bindings, preview the target and fields, then execute against the reviewed revision. A pending or unknown receipt needs follow-up.
- Use `Agents` from `@envoyos/sdk/Agents` to review definitions, submit a task, inspect its steps or cancel it.

Handle `ServiceError.reason` at the feature boundary. When present, `constraint` identifies the limit that blocked the request.
