/**
 * Transactions, cookies and refusals shared by the identity endpoint handlers on the Home and share origins.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Actor } from "@envoyos/identity/Contract"
import { CurrentActor } from "@envoyos/identity/Contract"
import { cookieAge, familyCookie, resolve } from "@envoyos/identity/Sessions"
import type { PayloadTooLarge } from "@envoyos/sdk/Errors"
import { type Duration, Effect } from "effect"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"

import * as Failure from "../../platform/http/Failure.ts"
import { context } from "../../platform/http/Request.ts"
import { cookie } from "./BrowserSession.ts"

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
    work: (session: HomeSession | undefined) => Effect.Effect<A, E, R>
  ) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const inRequest = yield* context(tx, request, apps)
        const session = yield* inRequest(resolve(request.cookies[familyCookie]))

        return yield* inRequest(work(session).pipe(Effect.provideService(CurrentActor, session?.actor)))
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
 * Sends the owner's session cookie again with a full age, so a host the owner keeps using never loses it. A guest's
 * session ends at a fixed time, so its cookie keeps the age it was set with.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const renewCookie = Effect.fnUntraced(function*(name: string, actor: Actor | undefined) {
  const { cookies } = yield* HttpServerRequest.HttpServerRequest
  const token = cookies[name]

  if (token && actor?.kind === "owner") yield* setCookie(name, token, cookieAge(actor.kind))
})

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
