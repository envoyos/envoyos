# Give apps access to AI

Open Console as the owner. Set up providers, grant roles and set limits there. The [vault](../platform/identity.md) keeps remote keys on the server. No profile starts enabled.

For API changes, use a recently verified owner session and CSRF proof. Each request must match the calling app's grants and deployment.

## Give an application model access

1. Open **Intelligence → Providers**. Add a named connection and enter its API key. **Test connection** requests the provider's model inventory without sending a prompt.
2. In **Profiles**, choose a connection and search its model list. Review the suggested capabilities and token limits. Saving the profile records the current catalog rates.
3. In **Budgets**, choose an application and enter the limit in dollars. For example, give Studio $10 per month. Add a separate $1 daily limit or a $3 monthly limit on classification. All three limits apply to classification. Both roles share the $10 monthly allowance.
4. In **Model access**, select the app and assign a profile to each role. Several roles or applications can use one profile. Select **Unassigned** and **Revoke** to withdraw a grant. Check usage and assignments in the application's **Intelligence** tab.

A role identifies a workload within one application. Grant each role separately. Roles in the same app share its budget.

## Turn on semantic search

Search uses the System role **Search embeddings** (`system/search-embedding`). It accepts only enabled embedding profiles with a vector size and the `internal` privacy class.

1. In **Profiles**, select the embedding capability and choose the **Vector size** the model returns: 384, 768, 1024 or 1536. **Test model** embeds one short text and reports the size it got back. A different size fails with a message to change it.
2. In **Model access**, select System and assign the profile to Search embeddings. A hosted provider also needs external processing allowed.
3. In **Budgets**, you can limit the Search embeddings role like any other role. A limit that stops embedding leaves documents queued until it resets.
4. In **Data → Search**, choose the privacy class and select **Use the assigned model**. The class defaults to confidential, and Console warns that the text of every searchable document goes to the model's provider. Choose private to keep content on Ollama. Adding a model needs a recent sign-in.
5. Follow the coverage while the model builds. Documents that fail 5 times are listed with their reason. When nothing is left in the queue, select **Switch to new model**.

Search keeps the previous model until you switch. The previous model's vectors are deleted 24 hours after the switch. Changing the role's profile or vector size never changes stored vectors: use the new model and switch again. If the query cannot be embedded, search answers lexically and its result carries `semantic: "unavailable"`. See [embedding models](../platform/workspace.md#embedding-models) for the API.

Installed apps request `intelligence.use` and declare their roles in the manifest. Each role states the operations, streaming and tool access the app needs. Until the owner approves the capability and assigns the role, keep the rest of the app available.

Installed AI accepts only the owner. Guests and testers cannot use a model, including external providers. Every request draws against the signed-in owner’s ceilings and each matching app policy. Discovery reports paused profiles and exhausted windows before submission. The gateway rechecks the grant and reserves the full quote at dispatch.

Read `model` on a generation or completed stream frame for the model selected after fallback. A `settled` charge includes the cost in microdollars. An `unresolved` charge keeps the reservation. A failure can also be `settled`: the provider billed it, and the gateway charged the usage it reported. A gateway failure can include a `receipt` request ID. Retry only transient failures confirmed `uncharged`. Treat a lost response, interrupted stream or duplicate key as uncertain. Never replay the operation under a fresh key to bypass a conflict.

Use the installed request's SDK service. Generate a unique key per invocation. This example sends text only after the owner has assigned a model.

```ts
import { Intelligence } from "@envoyos/sdk/Intelligence"
import { Effect } from "effect"

const summarize = Effect.gen(function*() {
  const models = yield* Intelligence
  if (!(yield* models.availability("summarize"))) return
  return yield* models.generate({
    role: "summarize",
    key: crypto.randomUUID(),
    input: documentText,
    privacy: "internal"
  })
})
```

Use `models.estimate` to quote the primary model. The response gives a token ceiling in `estimated` and the maximum charge in microdollars in `estimatedCost`. A quote holds no funds. Set `maxCost` to bound a generation, including fallback attempts. External MCP clients pay for their own inference.

Owners can read `GET /system/ai/roles` for active installations and role requirements. Use the returned installation UUID as `app` when posting to `/system/ai/roles`. Supply the current profile as `previous` or null on first assignment. A stale profile name fails with a conflict. Set `profile` to null to revoke.

```json
{
  "app": "650930da-7afc-41b6-976c-fdf63b352313",
  "role": "summarize",
  "previous": null,
  "profile": "desktop",
  "fallback": "cloud",
  "allowExternal": true,
  "allowCrossProvider": true
}
```

Omit the last three fields for local-only access without fallback. Any remote destination requires `allowExternal`. Changing providers on fallback also requires `allowCrossProvider`. Remove assignments before switching the provider of a primary or fallback profile. Private and restricted requests stay on Ollama even when external fallback is allowed. Each attempt rechecks the assignment, installation and budget.

The gateway moves to the next profile only when the provider provably did no billable work: a rate limit (429), an outage response (503, or 529 from Anthropic), a refused or unresolvable connection, or a full profile `concurrency`. These attempts settle at zero. If every candidate fails this way, the request fails with `Limited` or `Unavailable` and can be retried. Timeouts, 502, 504 and other server errors may have been charged, so the request fails with `Unknown` and keeps its reservation.

## Model selection and pricing

The server reads the public models.dev catalog for Anthropic, OpenAI, Google Gemini, OpenRouter and Cloudflare Workers AI. It caches successful responses for six hours. The picker lists text models with published rates. If the catalog is unavailable, you can still save a disabled profile without rates. Enabled profiles need verified rates. Catalog prices expire 30 days after saving. Save the profile again without a pricing override to refresh its rates. Expired or missing prices prevent dispatch. Your key may have access to a subset. **Test connection** checks the provider inventory separately.

Ollama lists installed models and uses a zero token charge. Only custom OpenAI-compatible connections accept a typed ID. An exact, unique catalog match supplies the rates. Otherwise save the profile disabled until the owner supplies verified pricing through the profiles API.

When a provider returns an unusable response, the gateway returns HTTP 502 with the tag `Malformed`. It omits provider output. The provider still billed the answer, so the attempt settles at the usage it reported.

The ledger applies published input, output, cache read, cache write, reasoning and context tier rates when available. Actual charges depend on the usage fields the provider returns. Discounts, special cache durations and media surcharges can differ from the published rates. The API still accepts explicit pricing for negotiated contracts.

## Connect a provider

Use the central API host. Send `provider` and `key` to `POST /system/ai/connections`. Save its returned ID in the profile's `connection` field. For Anthropic, an existing [connected account](../connections/integrations.md) ID in `integration` can replace the AI credential. Local Ollama can run without a key.

Set optional operator configuration in `.env.dev.local` for development or the [private provider environment](../platform/infrastructure.md) for production. Protect these files. Apply the same settings on API and worker hosts.

| Provider     | Routing                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`     | [Chat Completions](https://developers.openai.com/api/reference/resources/chat), embeddings, image generation and audio transcription                                          |
| `anthropic`  | [Messages](https://docs.anthropic.com/en/api/messages)                                                                                                                        |
| `google`     | [Gemini OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai)                                                                                                   |
| `openrouter` | [OpenRouter](https://openrouter.ai/docs/api/reference/overview)                                                                                                               |
| `cloudflare` | [Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) with `AI_CLOUDFLARE_ACCOUNT` set to the account's 32-character hexadecimal ID |
| `ollama`     | [Private inference](https://docs.ollama.com/openai) at `AI_OLLAMA_ORIGIN`. The default is `http://127.0.0.1:11434` inside the server's network namespace                      |
| `compatible` | Operator-selected remote HTTPS base URL in `AI_COMPATIBLE_BASE`, including its API prefix                                                                                     |

Ollama accepts loopback and literal private IPv4 addresses. Use a trusted private network or encrypted tunnel and a server configured for local inference only. All adapters reject redirects. Private processing assumes the configured machine itself never forwards prompts.

## Register a model

Check the provider's supported capabilities and prices before enabling a profile. For a local model, post this example to `/system/ai/profiles` with your installed model name and registered application ID.

```json
{
  "name": "desktop",
  "model": "your-local-model",
  "provider": "ollama",
  "apps": ["alpha"],
  "aliases": ["local", "fast"],
  "enabled": true,
  "modes": ["text", "structured"],
  "privacy": ["internal", "private"],
  "streaming": true,
  "context": 8192,
  "maxTokens": 512,
  "concurrency": 2,
  "timeoutMs": 60000,
  "pricing": { "revision": 1, "input": 0, "output": 0 }
}
```

List current profiles with `GET /system/ai/profiles`. To edit one, include the current `revision` in the replacement. Previous revisions remain available for accounting. Set `enabled` to false to withdraw the profile. Rotate keys from the Providers menu. Linked profiles keep the same connection ID. Revoke the previous key with its issuer.

An alias can match several profiles. Exact names take precedence, then lower numeric `priority` and then alphabetical order. A request with a revision requires the exact name and active revision. The `private` and `local` names and the `private` and `restricted` privacy levels require Ollama. Restricted requests require fresh owner verification. Set the privacy level explicitly when handling sensitive content. Otherwise it defaults to `internal` except for the `private` alias.

## Generate a result

Use the application's session and CSRF proof. Send a unique key for each logical invocation. Replaying a dispatched key returns a conflict because the gateway stores no response text. Example body for `POST /<app>/ai/generate` or `POST /<app>/ai/stream` follows.

```json
{
  "key": "briefing-2026-12-12",
  "profile": "local",
  "privacy": "private",
  "prompt": "Draft a project update.",
  "maxTokens": 256,
  "maxCost": 0
}
```

The stream returns server-sent events. Text can be partial. Trust a structured result only after `completed`. Tool proposals are checked against the submitted schemas and never executed by this layer. Closing the stream cancels the HTTP request. The gateway can fall back before dispatch or after an explicit provider rate rejection. A dropped stream or uncertain outcome never triggers a second generation.

- Use `structured` or `rerank` with a `schema` containing an Effect-supported JSON Schema draft 2020-12 definition. Reranking uses a structured prompt with candidate IDs. Avoid regular expression constraints and external references.
- Use `POST /<app>/ai/embed` with `key`, `profile` and one `prompt` of at most 32,768 characters for one vector. The result lists `vectors` and their `dimension`. An embedding profile must declare `dimension`: 384, 768, 1024 or 1536. OpenAI, OpenRouter and compatible endpoints receive it as `dimensions`. Other providers must return that length. A reply with another count or length fails as `Malformed`. A generation request in `embedding` mode only tests the model and returns no vector. An evaluation case in `embedding` mode embeds its prompt and reports the returned `dimension`.
- Use `vision` with a `media` object containing `mime` and `base64` for PNG, JPEG or WebP. Use `transcription` for WAV or MP3. Keep the request within the server's body limit.
- Use `image` with an OpenAI model returning base64 image data. The gateway does not follow provider image URLs. Image, transcription and embedding requests use the non-streaming API.

## Budget and review

The Console accepts dollars. The API uses integer USD microdollars. One dollar equals 1,000,000 units. Input, output and cached rates apply per million tokens. The fixed charge applies per request and the tool charge per proposal. Set a conservative fixed fee for non-token charges. Price revisions and configured context windows must agree with the provider for accurate limits. The gateway cannot verify an external invoice.

Post `{"period":"month","limit":1000000,"notifyAt":80}` to `/system/ai/budgets` to set a one-dollar monthly owner limit and an inbox threshold. Add `app`, `role`, `provider`, `model` or `agent` to narrow the policy. All matching policies apply. Optional fields include `tokens`, `requests`, `perRequest` and `paused`. Set `notifyOnly` to alert without blocking overages. When an enforced policy blocks a request, the inbox receives one alert per policy and window. A paused policy always blocks. The day, Monday-based week and month start at midnight UTC. Set `AI_PAUSED=true` across processes to stop new dispatches.

Read `GET /system/ai/budgets` for each full spending window. The `usage` field separates settled charges, held reservations and the number of unresolved attempts. Remaining funds exclude both settled and held amounts. Totals come from daily rollups in `ai.usage_days`, which every reservation, settlement and reconciliation updates in the same transaction, so pruning old request records does not change a balance. Reset times use Unix milliseconds. A policy denial identifies the blocking policy ID, period, constraint and reset time.

Each dispatch reserves the configured context window at conservative rates. An embedding call reserves the UTF-8 bytes of its inputs instead, with no output. Each input is cut to the profile's context in bytes before it is sent. Requests with tools also reserve up to 64 proposals. SDK adapters count function proposals and reject provider-hosted tools. Explicit rate rejections and outages before the provider accepts the request release the reservation. Unpriced profiles cannot dispatch. A rejected, cut-off or interrupted answer settles at the usage the provider reported before it ended. Only an attempt with no reported usage, such as a transport failure or an interruption before the first usage event, retains its reservation. `GET /system/ai/requests` lists the latest 500 attempts for the owner in the current environment. Use `GET /system/ai/requests/:id` for a single attempt. Compare provider records before posting `id` and verified `cost` to `/system/ai/settle`. The same charge can be confirmed repeatedly. Changing a settled charge fails. A stale running attempt can be reconciled after 11 minutes.

## Verify without spending

Run `pnpm test:database AI.test.ts` and `pnpm exec vitest run apps/server/test/integration/AIProviders.test.ts`. The tests use disposable credentials and loopback receivers. With fixtures enabled, `AI_FIXTURE_ORIGIN=http://127.0.0.1:PORT` redirects all providers to a controlled receiver under `/v1`. Use an isolated test vault. Never enable this override with real account keys.
