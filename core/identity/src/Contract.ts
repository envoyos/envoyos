import type { Transaction } from "@envoyos/database/Database"
import { Effect, Schema } from "effect"
import { createHash, randomBytes } from "node:crypto"

import { events } from "./Schema.ts"

export type Actor = { readonly id: string; readonly kind: "owner" | "guest"; readonly fresh: boolean }

/** @stability unstable */
export type Call = {
  readonly tx: Transaction
  readonly actor: Actor | undefined
  readonly now: number
  readonly origin: string
  readonly traceId: string
  readonly apps: ReadonlyArray<string>
}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}
export const denied = Effect.fail(new Unauthorized())
export const digest = (value: string) => createHash("sha256").update(value).digest("base64url")
export const secret = () => randomBytes(32).toString("base64url")

/** @stability unstable */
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
