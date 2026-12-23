# @envoyos/ai

Private. The AI gateway. Every model call from an app, an agent or Core goes through it. A caller asks for a role, and the gateway resolves the role to a pinned model profile revision and a provider connection. It reserves the maximum cost under every budget that applies, dispatches, and settles the charge in microdollars. Server only. Its tables live in the `ai` schema ([Schema.ts](src/Schema.ts)) and the `knowledge` schema ([context/Schema.ts](src/context/Schema.ts)). No prompt or model output is stored.

The owner configures connections, profiles, role assignments and budgets in Console. The app routes under `/<app>/ai/` (`generate`, `structured`, `embed`, `stream`, `retrieve`, `grounded` and `prompt`) and the owner routes live in [the server AI module](../../apps/server/src/modules/ai). Its [SearchEmbedder.ts](../../apps/server/src/modules/ai/SearchEmbedder.ts) serves search embeddings through the `system/search-embedding` role.

## Modules

- [Gateway.ts](src/Gateway.ts): `generate`, `stream`, `embed` and `estimate`. `embed` sends a batch in one provider call under one reservation.
- [Models.ts](src/Models.ts) and [Grants.ts](src/Grants.ts): profile revisions, role assignment and resolution. An installed app must hold `intelligence.use` and declare the role in its manifest.
- [Connections.ts](src/Connections.ts): named provider connections. Keys stay in the vault and never appear in responses. `test` probes a provider without sending a prompt.
- [Budgets.ts](src/Budgets.ts) and [budgets/](src/budgets): overlapping UTC limits (weeks start on Monday), the reservation ledger and pricing. A failed request is charged the usage the provider reported. Without reported usage, it keeps its full reservation until the owner reviews it.
- [Reports.ts](src/Reports.ts): usage and cost summaries and request inspection, without arguments or output.
- [context/](src/context) and [evaluations/Compare.ts](src/evaluations/Compare.ts): per-app knowledge indexes, retrieval that falls back to lexical search, and evaluation runs that keep scores but not test content.
- [providers/](src/providers): fixed provider origins and request builders for Anthropic, OpenAI, Google, OpenRouter, Cloudflare Workers AI, Ollama and an OpenAI-compatible endpoint.
- [Runtime.ts](src/Runtime.ts) and [runtime/](src/runtime): metered Anthropic, OpenAI and Gemini SDK clients for agents. Every SDK request rechecks its authorization.
- [Retention.ts](src/Retention.ts) and [Purge.ts](src/Purge.ts): request and usage retention, and app purge.

## Privacy classes

A request carries a privacy class. `private` and `restricted` requests go only to an Ollama profile at a private address. `restricted` also needs a fresh owner sign-in. Embeddings default to `confidential`.

## Configuration

- `EMBEDDINGS_PROVIDER`: `gateway` (default), `ollama` or `fixtures`.
- `AI_PAUSED`: when true, the process reserves no new dispatch.
- `AI_OLLAMA_ORIGIN`: default `http://127.0.0.1:11434`. It must be a private address.
- `AI_CLOUDFLARE_ACCOUNT` and `AI_COMPATIBLE_BASE`: the Workers AI account and the OpenAI-compatible base URL.
- `AI_FIXTURE_ORIGIN`: with `FIXTURES=true`, every provider call goes to this local origin.

## Test

These need Docker:

```sh
pnpm test:database apps/server/test/database/AI.test.ts apps/server/test/database/InstalledModels.test.ts apps/server/test/database/ModelPrices.test.ts
```

`@envoyos/agents`, `@envoyos/operations`, `@envoyos/recovery` and the server depend on it.
