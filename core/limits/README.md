# @envoyos/limits

Pure admission math shared by Core's ledgers. It decides whether one proposed charge fits a limit. It never reads or writes a ledger: the owning service locks its rows, reads each balance, calls this package and records the reservation in one transaction.

[Policy.ts](src/Policy.ts) is the only module.

- `calendar(period, now)` returns the half-open UTC window `{ start, resetsAt }` for a day, week or month. Weeks start on Monday.
- `assess(balance, requested)` compares one request with a `Balance`. `held` counts against the limit, so include uncertain charges there. `unresolved` reports the same charges and does not change the decision. Only an `enforced` limit sets `blocked`. `warning` is set when the request exceeds the limit or reaches `notifyAt` percent of it (100 by default).
- `capacity(balance, requested)` checks a hard ceiling, such as upload bytes or concurrent requests. It is always enforced.

```ts
import { capacity } from "@envoyos/limits/Policy"

const decision = capacity({ scope: "owner", unit: "bytes", limit: 10_000, settled: 9_000, held: 500 }, 1_000)
// decision.blocked === true, decision.remaining === 500
```

## Tests

```sh
pnpm vitest run core/limits
```

## Used by

- [AI budgets](../ai/src/Budgets.ts) and their [ledger](../ai/src/budgets/Ledger.ts).
- Storage quotas in [Quota.ts](../storage/src/uploads/Quota.ts) and [Reservation.ts](../storage/src/uploads/Reservation.ts).
- The server's [rate limits](../../apps/server/src/platform/ratelimit/Admission.ts) and [processing jobs](../../apps/server/src/modules/processing/Jobs.ts).
