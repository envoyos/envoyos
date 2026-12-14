/**
 * Owner-session job operations. Worker credentials never enter the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Result, type Submission } from "@envoyos/sdk/Jobs"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

const invoke = Effect.fnUntraced(function*(resource: string, payload: Schema.Json) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("jobs.run", resource, payload).pipe(
    Effect.mapError((error) => new ServiceError({ reason: error instanceof AccessDenied ? "Denied" : "Unavailable" }))
  )
  if (Schema.is(Schema.Struct({ failure: ServiceError.fields.reason }))(value)) {
    return yield* new ServiceError({ reason: value.failure })
  }

  return value
})

const decode = Schema.decodeUnknownEffect(Result)

/**
 * Reuse the submission key and input for transport retries.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submit = (request: typeof Submission.Type) =>
  invoke(request.job, { _tag: "Submit", request }).pipe(Effect.flatMap(decode))

/**
 * Inspect the current generation and committed output.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = (id: string) => invoke(id, { _tag: "Inspect" }).pipe(Effect.flatMap(decode))

/**
 * Cancel the run and prevent further renewals.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = (id: string) =>
  invoke(id, { _tag: "Cancel" }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.Literal(true))), Effect.asVoid)
