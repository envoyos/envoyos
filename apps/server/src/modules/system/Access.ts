/**
 * Browser authority and public failure mapping for workflow and event operations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { EventError } from "@envoyos/events/Events"
import { type Actor, denied, Unauthorized } from "@envoyos/identity/Contract"
import { JobError } from "@envoyos/workflows/Jobs"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { Effect } from "effect"
import { HttpServerError, HttpServerResponse } from "effect/http"

import { session } from "../identity/BrowserSession.ts"

/**
 * Maps event, job and schedule failures to safe HTTP responses. Only an invalid session returns 401. A policy refusal
 * returns 403 so browser clients keep the session. A body read past the limit Ingress set returns 413, which covers
 * chunked requests that declared no length.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const failure = (error: unknown) => {
  const reject = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))
  if (error instanceof Unauthorized) return reject(401, "Unauthorized")
  if (
    HttpServerError.isHttpServerError(error) && error.reason._tag === "RequestParseError" &&
    error.reason.reason === "BodyTooLarge"
  ) {
    return reject(413, "PayloadTooLarge")
  }
  if (error instanceof EventError || error instanceof JobError || error instanceof ScheduleError) {
    if (error.reason === "Denied") return reject(403, "Forbidden")
    if (error.reason === "Missing") return reject(404, "Missing")
    if (error.reason === "Invalid") return reject(400, "Invalid")
    if (error.reason !== "Busy") return reject(409, "Conflict")
  }
  return reject(503, "Unavailable")
}

/**
 * Checks the session before invoking an app operation outside the session transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const access =
  (apps: ReadonlyArray<string>, app: string) => <A, R>(work: (actor: Actor) => Effect.Effect<A, unknown, R>) =>
    session(apps, app, (call) => call.actor ? Effect.succeed(call.actor) : denied).pipe(
      Effect.flatMap(work),
      Effect.catch(failure)
    )

/**
 * Restricts an operation to the system owner and supplies the principal ID.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const owner = (apps: ReadonlyArray<string>) => <A, R>(work: (id: string) => Effect.Effect<A, unknown, R>) =>
  access(apps, "system")((actor) => work(actor.id))
