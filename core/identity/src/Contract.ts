/**
 * Principal and request context shared by authorization checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { Effect, Schema } from "effect"

import { events } from "./Schema.ts"

/**
 * An authenticated owner or guest with a separate indication of recent verification.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Actor = { readonly id: string; readonly kind: "owner" | "guest"; readonly fresh: boolean }

/**
 * Transaction, caller and request context shared by authorization and audit writes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Call = {
  readonly tx: Transaction
  readonly actor: Actor | undefined
  readonly now: number
  readonly origin: string
  readonly traceId: string
  readonly apps: ReadonlyArray<string>
  readonly installed?: ReadonlyArray<
    {
      readonly id: string
      readonly slug: string
      readonly revision?: number
      readonly restoring?: string | null
      readonly grants: ReadonlyArray<string>
      readonly release?: {
        readonly manifest: { readonly access?: { readonly actions: ReadonlyArray<string>; readonly tester: boolean } }
      }
    }
  >
}

/**
 * An access failure that withholds details about the requested resource.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}

/**
 * A failed effect for an unauthorized request.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const denied = Effect.failSync(() => new Unauthorized())

/**
 * Records the decision and trace ID in the caller's transaction.
 *
 * @stability unstable
 * @category logging
 * @since 0.0.1
 */
export const audit = Effect.fnUntraced(function*(call: Call, action: string, target: string, decision = "allow") {
  yield* call.tx.insert(events).values({
    actor: call.actor?.id ?? "anonymous",
    action,
    target,
    decision,
    at: call.now,
    trace: call.traceId
  })
})
