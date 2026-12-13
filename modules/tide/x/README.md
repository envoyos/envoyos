# X response parser

This package extracts Tide records from captured X responses without making network requests.

Check [Pages.ts](src/Pages.ts) and [Operations.ts](src/Operations.ts) first. They define which pages and operations the extension must skip and which responses Tide may retain. Keep the extension and server on the same rules.

[Raw.ts](src/Raw.ts) describes the fields Tide reads. [Responses.ts](src/Responses.ts) collects records and reports parse failures by path. [Posts.ts](src/Posts.ts) and [Users.ts](src/Users.ts) handle individual records. [Actions.ts](src/Actions.ts) interprets user actions.

Run `pnpm test modules/tide/x/test` at the repository root. Remove private content before adding [fixtures](test/fixtures).

## Read a timeline

```ts
import { captureRule } from "@envoyos/tide-x/Operations"
import { parseResponse } from "@envoyos/tide-x/Responses"

export function readTimeline(body: unknown) {
  const operation = "HomeTimeline"
  if (captureRule(operation) === "parsed") {
    return parseResponse(operation, body)
  }
}
```

Use `entries` for feed order. The `posts` and `users` collections also include nested records. Inspect `failures` even when some posts parsed successfully. A response with `timeline: true` can contain zero entries.

When X changes a payload, reduce it to the smallest anonymized fixture that reproduces the failure. Check that valid neighboring records still parse. Preserve the refusal rules for private operations.
