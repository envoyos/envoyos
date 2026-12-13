# Model gateway

The gateway sends requests only through profiles approved for the calling app and deployment. No profile ships enabled. Use a recent owner session and CSRF proof for configuration. Keep remote API keys in the [credential vault](identity.md).

## Configure Tide

Sign in as owner and open **Models → Configure Tide**. Choose Anthropic or OpenAI, enter a provider API key, and confirm the model IDs and USD rates per million tokens. Use OpenAI Responses models that support tools, vision, streaming and structured output. Codex account logins are not API keys.

The server reads the public [models.dev catalog](https://models.dev/api.json) and caches successful lookups for six hours. The owner-only `GET /system/ai/catalog` endpoint returns matching model IDs and base prices, including cached input when available. The catalog receives no credentials or prompts. Select **Override** for negotiated prices. Unlisted models and unavailable catalogs allow manual rates. Prices stay fixed until you save the profiles again. Review provider-specific tiers and surcharges separately.

The Console sends the key once over HTTPS to `POST /system/ai/install`. The server requires recent authentication, stores the key in the credential vault, and updates both profile revisions atomically. A concurrent edit cancels the transaction. Preview uses simulated data and never accepts a key. The deployment AI switch, user preferences and budgets still apply.

## Connect a provider

Use the central API host. Send `provider` and `key` to `POST /system/ai/connections`. Save its returned ID in the profile's `connection` field. For Anthropic, an existing [connected account](integrations.md) ID in `integration` can replace the AI credential. Local Ollama can run without a key.

Set optional operator configuration in `.env.dev.local` for development or [Dokploy Environment](operations/dokploy.md) for production. Protect these files. Apply the same settings on API and worker hosts.

| Provider     | Routing                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`     | [Chat Completions](https://developers.openai.com/api/reference/resources/chat), embeddings, image generation and audio transcription                                                  |
| `anthropic`  | [Messages](https://docs.anthropic.com/en/api/messages)                                                                                                                                |
| `google`     | [Gemini OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai)                                                                                                           |
| `openrouter` | [OpenRouter](https://openrouter.ai/docs/api/reference/overview)                                                                                                                       |
| `cloudflare` | [Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) with `ENVOYOS_AI_CLOUDFLARE_ACCOUNT` set to the account's 32-character hexadecimal ID |
| `ollama`     | [Private inference](https://docs.ollama.com/openai) at `ENVOYOS_AI_OLLAMA_ORIGIN`. The default is `http://127.0.0.1:11434` inside the server's network namespace                      |
| `compatible` | Operator-selected remote HTTPS base URL in `ENVOYOS_AI_COMPATIBLE_BASE`, including its API prefix                                                                                     |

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

List current profiles with `GET /system/ai/profiles`. To edit one, include the current `revision` in the replacement. Previous revisions remain available for accounting. Set `enabled` to false to withdraw the profile. To rotate an AI key, register the replacement and update each profile. Revoke the previous key with its issuer.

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
- Use `embedding` for one numeric vector. Pin a name and revision when building an index.
- Use `vision` with a `media` object containing `mime` and `base64` for PNG, JPEG or WebP. Use `transcription` for WAV or MP3. Keep the request within the server's body limit.
- Use `image` with an OpenAI model returning base64 image data. The gateway does not follow provider image URLs. Image, transcription and embedding requests use the non-streaming API.

## Budget and review

Use integer USD microdollars. One dollar equals 1,000,000 units. Input, output and cached rates apply per million tokens. The fixed charge applies per request and the tool charge per proposal. Set a conservative fixed fee for non-token charges. Price revisions and configured context windows must agree with the provider for accurate limits. The gateway cannot verify an external invoice.

Post `{"period":"month","limit":1000000,"notifyAt":80}` to `/system/ai/budgets` to set a one-dollar monthly owner limit and an inbox threshold. Add `app`, `provider` or `agent` to narrow the policy. All matching policies apply. Optional fields include `tokens`, `requests`, `perRequest` and `paused`. The day, Monday-based week and month start at midnight UTC. Set `ENVOYOS_AI_PAUSED=true` across processes to stop new dispatches.

Each dispatch reserves the configured context window at conservative rates. Unpriced profiles cannot dispatch. Missing usage, interruptions and uncertain charges retain their reservations. Inspect `GET /system/ai/usage` for the latest 500 attempts. Compare provider records before posting `id` and verified `cost` to `/system/ai/settle`. The same charge can be confirmed repeatedly. Changing a settled charge fails. A stale running attempt can be reconciled after 11 minutes.

## Verify without spending

Run `pnpm test:database AI.test.ts` and `pnpm exec vitest run apps/server/test/integration/AIProviders.test.ts`. The tests use disposable credentials and loopback receivers. With fixtures enabled, `ENVOYOS_AI_FIXTURE_ORIGIN=http://127.0.0.1:PORT` redirects all providers to a controlled receiver under `/v1`. Use an isolated test vault. Never enable this override with real account keys.
