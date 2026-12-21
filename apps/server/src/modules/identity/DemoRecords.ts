/**
 * The records a guest keeps under a registered app's invitation, behind a reference the fixtures layer fills.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { CurrentTransaction } from "@envoyos/database/Database"
import type { RequestServices } from "@envoyos/identity/Contract"
import type { DemoView } from "@envoyos/protocol/Identity"
import { type Forbidden, type FreshSignInRequired, type Invalid, Missing, type Unauthorized } from "@envoyos/sdk/Errors"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Context, Effect } from "effect"

type Refusal = Unauthorized | Forbidden | FreshSignInRequired | Invalid | Missing

/**
 * Reads or adds a guest's records, clears an invitation's records, and lists the record IDs a grant can see.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DemoStore {
  readonly read: (
    body: unknown
  ) => Effect.Effect<typeof DemoView.Type, Refusal | EffectDrizzleQueryError, RequestServices>
  readonly reset: (
    input: unknown
  ) => Effect.Effect<{ readonly id: string }, Refusal | EffectDrizzleQueryError, RequestServices>
  readonly visible: (grant: string) => Effect.Effect<ReadonlySet<string>, EffectDrizzleQueryError, CurrentTransaction>
}

/**
 * The demo record store. Production has no registered apps, so the default finds nothing: reads and resets fail
 * with `Missing` and a grant sees no records.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const DemoRecords = Context.Reference<DemoStore>("@envoyos/server/identity/DemoRecords", {
  defaultValue: () => ({
    read: () => Effect.fail(new Missing()),
    reset: () => Effect.fail(new Missing()),
    visible: () => Effect.succeed(new Set())
  })
})
