# Tide server

The platform loads Tide through [the server adapter](../../../apps/server/src/modules/tide/Runtime.ts). [Api.ts](src/roles/Api.ts) exposes the [domain API](../domain/README.md). [Workers.ts](src/roles/Workers.ts) executes background work and [Schedules.ts](src/roles/Schedules.ts) registers periodic jobs.

The platform owns migrations, storage quotas, and model budgets. [Models.ts](src/platform/models/Models.ts) checks available roles. [Spend.ts](src/modules/ai/Spend.ts) combines job preferences with gateway spending.

Run `pnpm test:tide` at the repository root for product integration tests. Run `pnpm test:database` with Docker to check [session access](../../../apps/server/test/database/TideAccess.test.ts) through the platform.

## Run the product locally

Start the [development stack](../../../docs/development/README.md) with Tide enabled. Open Tide from Home and check the session request at `/tide/auth/session`. Add a tracked account and [pair the extension](../extension/README.md) to supply captures. The web preview uses fixtures and never exercises ingestion.

## Diagnose missing work

- If a captured post never appears, check the paired device, then compare the operation with the [capture rules](../x/src/Operations.ts).
- If scheduled work stops, check `TIDE_SCHEDULES_ENABLED` and the active worker role. A registered schedule and a running worker do different jobs.
- If only AI work stops, check the app's role assignments and spending limits in Console, then inspect Tide's own job preferences. Increasing a Tide cap cannot override a platform limit.
