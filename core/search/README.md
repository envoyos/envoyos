# Search

Applications contribute searchable documents to a shared index. A result can disappear immediately when access changes, even while the index still contains the old document.

## Index a new resource type

1. Define a stable resource ID and a revision that advances for updates and deletions.
2. Implement enumeration for rebuilds and a current-access check for reads. Use the same identifiers in both paths.
3. Queue changes when the source record changes. Include deletions so an old indexing job cannot bring a removed document back.

## Where to make changes

Each [search provider](src/Providers.ts) enumerates resources and checks access. [Indexing.ts](src/Indexing.ts) compares revisions so an old update cannot undo a newer deletion.

External indexes supply candidates. [Documents.ts](src/Documents.ts) checks current permissions before returning results. [Rebuild.ts](src/Rebuild.ts) records progress and checks coverage before a model switch.

## Check the result

Search for a distinctive term, then revoke access and repeat the same query. The result should disappear. For a missing document, compare the indexed revision with the source and check rebuild coverage.

See [workspace services](../../docs/platform/workspace.md) and the [behavior checks](../../apps/server/test/database/Search.test.ts).
