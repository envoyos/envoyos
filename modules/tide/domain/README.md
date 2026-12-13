# Tide domain

[Api.ts](src/Api.ts) combines the endpoint groups under `/tide`. [Contract.ts](src/Contract.ts) defines the contract version. [Ids.ts](src/Ids.ts) and [Errors.ts](src/Errors.ts) define the identifiers and failures that the web app, extension, and server exchange.

Keep decisions that need no database or network here. For example, [Jobs.ts](src/models/Jobs.ts) decides whether a model job can run. Run `pnpm test modules/tide/domain/test` at the repository root for [domain tests](test/unit).

## Check whether a job can run

```ts
import { checkSpend } from "@envoyos/tide-domain/models/Jobs"

const decision = checkSpend({
  job: "draftCheck",
  on: true,
  day: { spent: 0, cap: 100 },
  month: { spent: 0, cap: 1000 }
})
```

Use the same units for spend and caps. Inspect `decision._tag` before queuing work. Try `on: false` to see the disabled case. This rule expresses Tide's preferences. The platform gateway still enforces the owner's budget when the request runs.

## Change an endpoint

Start with its schema, update the server implementation, then check the browser and extension callers. Review the contract version whenever existing clients would interpret the response differently. Keep parsing rules for captured X payloads in the [X parser](../x/README.md).
