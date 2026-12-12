/**
 * Principal and request context shared by authorization checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { Effect, Schema } from "effect"
import { createHash, randomBytes } from "node:crypto"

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
export const denied = Effect.fail(new Unauthorized())

/**
 * Computes a base64url SHA-256 digest for comparing opaque secrets.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const digest = (value: string) => createHash("sha256").update(value).digest("base64url")

/**
 * Generates a URL-safe secret from 32 random bytes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const secret = () => randomBytes(32).toString("base64url")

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
