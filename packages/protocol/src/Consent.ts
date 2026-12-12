/// <reference lib="dom" />

/**
 * Browser operations on the trusted authentication origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { ShareOptions } from "./Sharing.ts"

/**
 * Send a same-origin identity command. Response bodies require decoding by the caller.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const post = Effect.fnUntraced(function*(op: string, body: unknown) {
  const response = yield* Effect.tryPromise((signal) =>
    fetch("/identity/" + op, {
      signal,
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
  )

  if (!response.ok) return yield* Effect.fail("Access denied")
  const result: unknown = yield* Effect.tryPromise(() => response.json())
  return result
})

/**
 * Start and verify a named invitation without persisting the fragment.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function invitation(link: string) {
  return {
    request: post("verify-invite", { link }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ delivery: Schema.String })))
    ),
    verify: (code: string) =>
      post("verify-invite", { link, code }).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ invitation: Schema.NonEmptyString })))
      )
  }
}

/**
 * Invoke after reviewing the target, audience, permissions and expiry on the identity host.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const createShare = (options: typeof ShareOptions.Type) =>
  Schema.decodeUnknownEffect(ShareOptions)(options).pipe(
    Effect.flatMap((input) => post("share-create", input)),
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String, fragment: Schema.String })))
  )
