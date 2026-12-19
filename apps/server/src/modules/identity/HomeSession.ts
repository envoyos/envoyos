/**
 * Transactions, cookies and refusals shared by the identity endpoint handlers on the Home and share origins.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import { familyCookie, resolve } from "@envoyos/identity/Sessions"
import { type PayloadTooLarge, Unauthorized } from "@envoyos/sdk/Errors"
import { type Duration, Effect } from "effect"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"

import * as Failure from "../../platform/http/Failure.ts"
import { context, cookie } from "./BrowserSession.ts"

/**
 * The Home session the request presented, if it is still valid.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HomeSession = NonNullable<Effect.Success<ReturnType<typeof resolve>>>

/**
 * Runs `work` in one transaction with the Home session the request presented, if any. Public ceremonies use it to
 * rotate an existing session and to let a signed-in owner add a passkey.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const homeTransaction = Effect.fnUntraced(
  function*<A, E, R>(
    apps: ReadonlyArray<string>,
    work: (call: Call, session: HomeSession | undefined) => Effect.Effect<A, E, R>
  ) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const call = yield* context(tx, request, apps)
        const session = yield* resolve(call, request.cookies[familyCookie])

        return yield* work({ ...call, actor: session?.actor }, session)
      })
    )
  }
)

/**
 * Sets a secure HTTP-only cookie on the response the endpoint sends.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setCookie = (name: string, value: string, age?: Duration.Input) =>
  HttpEffect.appendPreResponseHandler((_, response) => Effect.succeed(cookie(name, value, age)(response)))

/**
 * Sets a header on the response the endpoint sends, including an error response.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setHeader = (name: string, value: string) =>
  HttpEffect.appendPreResponseHandler((_, response) =>
    Effect.succeed(HttpServerResponse.setHeader(response, name, value))
  )

/**
 * Turns a core refusal into the error that names its meaning on this endpoint. Behind a session middleware the
 * caller is signed in, so a refusal must never answer 401 and sign the browser out.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const refusedAs =
  <W>(make: () => W) => <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, W | Exclude<E, Unauthorized>, R> =>
    Effect.catch(effect, (error): Effect.Effect<never, W | Exclude<E, Unauthorized>> =>
      // Every other failure is not an `Unauthorized`, which the compiler cannot narrow for a generic `E`.
      Effect.fail(error instanceof Unauthorized ? make() : error as Exclude<E, Unauthorized>))

type WireClass = new(...args: never) => Failure.Wire

/**
 * Keeps the listed sdk errors, maps an oversized body to `PayloadTooLarge` and lets every other failure die, so
 * Ingress reports it once. List only what the endpoint and its middleware declare.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const declareOnly = <const Classes extends ReadonlyArray<WireClass>>(...classes: Classes) => {
  const known = (error: unknown): error is InstanceType<Classes[number]> =>
    classes.some((item) => error instanceof item)

  return <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ): Effect.Effect<A, InstanceType<Classes[number]> | PayloadTooLarge, R> =>
    Effect.catch(effect, (error): Effect.Effect<never, InstanceType<Classes[number]> | PayloadTooLarge> => {
      if (known(error)) return Effect.fail(error)

      const tooLarge = Failure.tooLarge(error)

      return tooLarge ? Effect.fail(tooLarge) : Effect.die(error)
    })
}
