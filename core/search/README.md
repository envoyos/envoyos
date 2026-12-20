# Search

Applications contribute searchable documents to a shared index. A result can disappear immediately when access changes, even while the index still contains the old document.

## Index a new resource type

1. Define a stable resource ID and a revision that advances for updates and deletions.
2. Implement enumeration for rebuilds and a current-access check for reads. Use the same identifiers in both paths.
3. Queue changes when the source record changes. Include deletions so an old indexing job cannot bring a removed document back.

## Where to make changes

Each [search provider](src/Providers.ts) enumerates resources and checks access. [Indexing.ts](src/Indexing.ts) compares revisions so an old update cannot undo a newer deletion.

External indexes supply candidates. [Documents.ts](src/Documents.ts) ranks lexical and semantic candidates and checks current permissions before returning results. [Rebuild.ts](src/Rebuild.ts) rebuilds the document projection from the providers.

Semantic search runs on one embedding model at a time. [Models.ts](src/Models.ts) adds the model bound to the `system/search-embedding` role as `building`, reports coverage, activates it and retires the previous model 24 hours later. [Embedding.ts](src/Embedding.ts) is the scheduler task that embeds queued documents in batches of `SEARCH_EMBED_BATCH`. [Embedder.ts](src/Embedder.ts) is the call it makes. The server supplies it through the AI gateway, so search never calls a provider. Vector sizes are 384, 768, 1024 and 1536, each with its own HNSW index.

## Check the result

Search for a distinctive term, then revoke access and repeat the same query. The result should disappear. For a missing document, compare the indexed revision with the source and check rebuild progress.

For semantic search, add the model, wait until every document is embedded or failed, activate it and search for a synonym. If the embedding call fails, the search answers lexically and its result carries `semantic: "unavailable"`.

See [workspace services](../../docs/platform/workspace.md) and the [behavior checks](../../apps/server/test/database/Search.test.ts).
