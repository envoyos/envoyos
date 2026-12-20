# AI gateway

The gateway lets each application ask for a capability by name. Operators can switch models, rotate keys and cap spending without changing application code.

## Give Studio two models and one budget

1. In Console, open Intelligence and add a provider connection. Test it before creating a profile.
2. In Models, create a profile for drafting and another for classification. Pick models that support the capabilities shown for each role.
3. In Model access, select Studio and assign each profile to its role.
4. In Budgets, give Studio a monthly limit of $10. Add a $1 daily limit if you also want to cap bursts. Both roles draw from the same application limits.

## Turn on semantic search

1. In Models, create an embedding profile and choose its vector size: 384, 768, 1024 or 1536. Test model reports the size the model returned.
2. In AI access, select System and assign the profile to Search embeddings (`system/search-embedding`).
3. In Budgets, optionally limit the Search embeddings role.
4. In Data > Search, choose the privacy class and use the assigned model. Switch to it once every document is embedded.

## Where to make changes

Applications request a role. The gateway resolves its model profile and provider connection. [Gateway.ts](src/Gateway.ts) handles generation, streaming and batched embeddings. [Budgets.ts](src/Budgets.ts) enforces overlapping limits and tracks charges that need review.

Configure connections, profiles, role assignments, and spending limits in Console. Keep provider credentials out of app settings. [Reports.ts](src/Reports.ts) supplies usage and cost summaries.

## Check the result

Make one request from Studio and check Usage for the application, request count and token totals. If a request hits a limit early, check outstanding reservations and any narrower limits before raising the budget.

The gateway reports `Malformed` if Anthropic stops at the token limit, even when the response contains text. Check the reservation before submitting a new request.

See [model access and budgets](../../docs/intelligence/ai.md) and the [behavior checks](../../apps/server/test/database/AI.test.ts).
