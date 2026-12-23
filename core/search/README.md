# @envoyos/search

Core's search projection. Apps and Core sources write revisioned documents and links into one index. A query ranks lexical, trigram and vector candidates, then checks every hit against current access before it returns. A result disappears as soon as access changes, even while the index still holds the old document.

## Modules

- [Providers.ts](src/Providers.ts): the `Provider` contract. A provider enumerates its records for rebuilds and resolves a batch of candidate IDs for the current `Viewer`, returning only what that viewer may see now. A `localOnly` provider is never sent to an external index. Installed apps' projections are `localOnly`.
- [Indexing.ts](src/Indexing.ts): `write` and `upsert` store one document with a revision guard, so an old update cannot undo a newer deletion. They also store links, queue semantic documents for embedding and bump the app's cache generation. One transaction writes documents of one app only.
- [Documents.ts](src/Documents.ts): `search(providers, viewer, query, options)` fuses a lexical list with a k-NN list by reciprocal rank. Without an active model, or when embedding fails, the answer is lexical and carries `semantic: "unavailable"`.
- [Rebuild.ts](src/Rebuild.ts): checkpointed provider scans that rebuild the projection, and `diagnostics`.
- [External.ts](src/External.ts): optional Meilisearch or Typesense delivery. External indexes supply candidates only.
- [Models.ts](src/Models.ts): the embedding model lifecycle. `add` builds the model bound to the `system/search-embedding` AI role. `activate` needs every queue row embedded or failed 5 times. The replaced model retires 24 hours later. Vectors come in 384, 768, 1024 and 1536 dimensions, each with its own HNSW index.
- [Embedding.ts](src/Embedding.ts): `embedPass`, the scheduler's `Search.embed` task. It embeds queued documents outside any transaction and stores a vector only if the document still has the embedded digest.
- [Embedder.ts](src/Embedder.ts): the embedding service search depends on. Core AI depends on this package, so the server provides `Embedder` through the AI gateway and search never calls a provider itself.
- [Schema.ts](src/Schema.ts): the `search` PostgreSQL schema (documents, links, models, embeddings, generations, embedding queue, delivery lease and rebuilds).
- [SearchConfig.ts](src/SearchConfig.ts): `SEARCH_PROVIDER` (`postgres` by default, `meilisearch` or `typesense`) with `SEARCH_URL`, `SEARCH_KEY` and `SEARCH_INDEX`, plus `SEARCH_BATCH_SIZE` (1 to 200, default 50) and `SEARCH_EMBED_BATCH` (1 to 128, default 32).
- [Purge.ts](src/Purge.ts): removes a purged app's cache generation.

## Operator commands

[Command.ts](src/Command.ts) runs through [apps/server/src/Search.ts](../../apps/server/src/Search.ts) with the server's configuration, including `DATABASE_URL`. Use `pnpm run search`, because `pnpm search` is pnpm's own registry search.

```sh
pnpm run search status
pnpm run search rebuild [--batch 50] [--steps 100] [--restart]
pnpm run search sync
pnpm run search models
pnpm run search model add [--privacy CLASS]
pnpm run search model activate --key KEY
pnpm run search model retry --key KEY
```

## Tests

```sh
pnpm test:database apps/server/test/database/Search.test.ts apps/server/test/database/AppSearch.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker. The package has no tests of its own.

## Used by

`apps/server`: owner and app search in the [workspace module](../../apps/server/src/modules/workspace), the scheduler tasks and the search CLI. [@envoyos/ai](../ai/README.md) builds its knowledge index and retrieval on the providers, `search` and the schema.
