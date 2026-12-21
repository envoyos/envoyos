# Build AI into an app

[Configure a model and budget](ai.md) in Console first. The owner uses the system session for administration. An application uses its own session at the API host. Guests and public share recipients cannot call models.

Use this guide to pass context, manage memory and delegate tools. For long-running tasks, [define an agent](agents.md). For an external tool client, [connect through OAuth](mcp.md).

Use `intelligenceClient` with the app API base URL, including the app path. Use `intelligenceAdmin` with the API origin. Pass the corresponding CSRF proof to each client. Scalar lists the request schemas under `/docs`.

## Give a model context

Enable search and semantic indexing for the app. Choose an embedding profile before sending documents to it. For private material use a private profile. Call `POST /system/ai/index/:app` with the exact profile revision and its vector size: 384, 768, 1024 or 1536. Each call embeds up to `batch` documents in one provider request.

```json
{ "profile": "desktop", "revision": 1, "privacy": "private", "dimension": 768, "batch": 10 }
```

Repeat until `complete` is true. Repeat after document changes. A partial replacement leaves the previous index active. To roll back, submit the previous configuration while its profile revision is still available. Retention keeps the vectors of the two newest configurations of each index and deletes older ones, so rolling back further rebuilds from scratch.

Use `POST /<app>/ai/retrieve` to inspect evidence. Choose lexical, semantic or hybrid retrieval. Hybrid search can fall back to lexical matches. The active embedding profile receives the query for semantic search.

```json
{ "query": "travel receipts", "strategy": "hybrid", "limit": 5, "bytes": 4096, "tokens": 2048 }
```

For an answer, send that object under `retrieve` and a generation request under `input` to `POST /<app>/ai/grounded`. This uses private inference and excludes external embedding calls. The response includes the sources supplied to the model. Check the source IDs and revisions before relying on a claim.

## Publish instructions and manage memory

Use `POST /system/instructions` for a prompt, skill or standing instruction. Start at revision zero and pass the last returned revision when editing. Use `GET /system/prompts?history=true` and `GET /system/skills?history=true` for previous versions.

```json
{
  "kind": "prompt",
  "name": "review",
  "description": "Review a proposed project",
  "scope": "application",
  "apps": ["alpha"],
  "enabled": true,
  "revision": 0,
  "content": "Identify the main risk in the proposed project.",
  "input": { "type": "object", "required": ["project"], "properties": { "project": { "type": "string" } } },
  "output": { "type": "object", "required": ["risk"], "properties": { "risk": { "type": "string" } } }
}
```

Call `POST /alpha/ai/prompt` with a unique request key. The server validates parameters before dispatch and checks the model response against the stored output schema.

```json
{
  "context": { "prompt": "review", "skills": [], "memory": false },
  "parameters": { "project": "Move the archive to a home NAS" },
  "input": { "profile": "local", "prompt": "Keep it short.", "key": "archive-review-01", "maxCost": 0 }
}
```

Memory is opt-in. Use `POST /system/memories` to save an entry. Mark suggestions as inferred. They stay out of context until the owner confirms the exact revision. Working and conversation entries require an expiry in Unix milliseconds. Use `POST /system/memories/:id` to confirm, pin, unpin or delete a revision. A freshly verified owner can export live entries through `GET /system/memories`. Protect that response as plaintext. The CLI lists metadata only.

## Delegate tools

Create a workspace connection with `POST /system/connections/workspace`. Discover targets with kind `workspace` and create an [app binding](../connections/integrations.md) for target `self`. Select only the required operations.

- Reads include `workspace.applications.current`, `workspace.storage.list`, `workspace.search.find`, `workspace.settings.search`, `workspace.events.list` and `workspace.workflows.list`.
- Writes include `workspace.storage.move`, `workspace.workflows.report` and `workspace.notifications.create`.

Delegate specific binding revisions to [agents](agents.md) or [MCP clients](mcp.md). Skills can require a capability. They cannot grant it.

## Compare profiles

In **Model access**, select an app, connect a provider, create a profile and set an enforced budget. Assign a compatible profile to a role. **Test model** sends one synthetic example to the saved revision, with fallback off. External tests require a matching enforced limit, a per-call ceiling in USD and explicit consent. **Test connection** only lists available models.

Send `consent: true`, an app ID, up to five profiles, a per-call `maxCost` and up to twenty cases to `POST /system/ai/evaluations`. External calls require a matching enforced budget. An alert-only policy does not count. Each case supplies a name, generation input, expected text markers and citation IDs. Use public examples and non-sensitive names. The report records latency, cost, schema validity, proposed tool names and the fraction of markers present. A matching marker alone does not establish factual accuracy.

Inspect results with `pnpm ai evaluations`, `pnpm ai costs` and `pnpm ai requests`. Use `pnpm agents runs`, `pnpm mcp clients`, `pnpm skills list` and `pnpm memory list` to inspect related state.
