/**
 * One write atom per identity endpoint the account flow calls, on the Home origin. The calls use the endpoint
 * callers from `@envoyos/client/Endpoint` instead of the full typed client, because the sign-in page loads no other
 * API code. Each atom fails only with the endpoint's declared errors and the browser's own (`accountErrors.ts`).
 * Transport and decode failures are defects, which the screens show with their fallback copy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityAccount, identityCeremony, identityOwner } from "@envoyos/api/Identity"
import { confirming } from "@envoyos/client/Confirmation"
import * as Endpoint from "@envoyos/client/Endpoint"
import { type Credentials, credentialsAtom } from "@envoyos/client/Passkeys"
import type { PasswordRequest } from "@envoyos/protocol/Identity"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom } from "effect/reactivity"

import { markPasskey } from "../../../lib/passkeyMarker.ts"
import { forgetSignedIn } from "../../../lib/sessionMarker.ts"
import { pushDeviceAtom } from "../../notifications/atoms/device.ts"
import { WrongCode } from "../model/accountErrors.ts"

/**
 * The HTTP client the identity atoms send through. Live it is `fetch`. A preview sets an in-memory client on its own
 * registry, so a preview never reaches the API.
 *
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const identityTransportAtom = Atom.make<Layer.Layer<HttpClient.HttpClient>>(FetchHttpClient.layer).pipe(
  Atom.keepAlive
)

/**
 * Sends to the Home origin through `identityTransportAtom`. A refusal that needs a recent sign-in asks the owner and
 * sends the request again.
 *
 * @stability unstable
 * @category runtimes
 * @since 0.0.1
 */
export const identityRuntime = Atom.runtime((get) =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.map(HttpClient.HttpClient, (client) =>
      client.pipe(
        // Same-origin requests carry the Home cookie. A redirect would leave the origin, so it fails instead.
        HttpClient.mapRequest(HttpClientRequest.prependUrl(location.origin)),
        HttpClient.transform((response) =>
          Effect.provideService(response, FetchHttpClient.RequestInit, { redirect: "error" })
        ),
        confirming(get.registry)
      ))
  ).pipe(Layer.provide(get(identityTransportAtom)))
)

const ceremony = Endpoint.group(identityCeremony, { baseUrl: "" })
const account = Endpoint.group(identityAccount, { baseUrl: "" })
const owner = Endpoint.group(identityOwner, { baseUrl: "" })

/**
 * Which ceremony a passkey runs. `secret` is the invitation for `guest` and the recovery code for `recover`. With
 * `expect`, the server refuses a passkey of the other account kind before it signs anyone in.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PasskeyInput {
  readonly mode: "guest" | "recover" | "add" | "login"
  readonly secret?: string | undefined
  readonly expect?: "owner" | "guest" | undefined
}

const passkeyCeremony = Effect.fnUntraced(function*(credentials: Credentials, input: PasskeyInput) {
  const expect = input.expect ? { expect: input.expect } : {}
  const start = yield* ceremony.begin({
    payload: { mode: input.mode, ...(input.secret ? { secret: input.secret } : {}), ...expect }
  })

  const credential = yield* (input.mode === "login" ? credentials.get : credentials.create)(start.options)

  const result = yield* ceremony.finish({ payload: { challenge: start.challenge, credential, ...expect } })
  yield* Effect.sync(markPasskey)

  return result
})

/**
 * Owner password sign-in, setup, change, recovery and restore (`POST /identity/password`).
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const passwordAtom = identityRuntime.fn<typeof PasswordRequest.Type>()((payload) =>
  ceremony.password({ payload }).pipe(Endpoint.declared)
).pipe(Atom.setIdleTTL(0))

/**
 * A whole passkey ceremony: `begin`, the browser prompt, then `finish`. A dismissed prompt fails with
 * `CeremonyCancelled`.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const passkeyAtom = identityRuntime.fn<PasskeyInput>()((input, get) =>
  passkeyCeremony(get(credentialsAtom), input).pipe(Endpoint.declared)
).pipe(Atom.setIdleTTL(0))

/**
 * Keep the owner's Home cookie from expiring (`POST /identity/renew`). Reading it sends the request once.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const renewAtom = identityRuntime.atom(ceremony.renew({ payload: {} })).pipe(Atom.setIdleTTL(0))

/**
 * Email a code for a mailed invitation, or check one (`POST /identity/verify-invite`). A wrong code fails with
 * `WrongCode`.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const verifyInviteAtom = identityRuntime.fn<{ readonly link: string; readonly code?: string | undefined }>()(
  Effect.fnUntraced(function*({ link, code }) {
    const result = yield* ceremony["verify-invite"]({ payload: { link, ...(code ? { code } : {}) } }).pipe(
      Endpoint.declared
    )
    if ("verified" in result && !result.verified) return yield* new WrongCode()

    return result
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Sign in with an existing guest passkey, then bind the invitation to that guest (`POST /identity/claim`). Returns
 * the guest's ID, which the owner confirms.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const claimAtom = identityRuntime.fn<{ readonly invitation: string }>()(
  Effect.fnUntraced(function*({ invitation }, get) {
    const guest = yield* passkeyCeremony(get(credentialsAtom), { mode: "login", expect: "guest" }).pipe(
      Endpoint.declared
    )
    yield* account.claim({ payload: { invitation } }).pipe(Endpoint.declared)

    return guest
  })
).pipe(Atom.setIdleTTL(0))

/**
 * End this browser's push subscription, then the current Home session (`POST /identity/logout`), so alerts stop
 * reaching a browser nobody is signed in to. Core disables the channel at its next refused send.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const logoutAtom = identityRuntime.fn<void>()((_, get) =>
  get(pushDeviceAtom).unsubscribe.pipe(
    // A browser that cannot end its subscription must still be able to sign out.
    Effect.ignore,
    Effect.andThen(account.logout({ payload: {} }).pipe(Endpoint.declared)),
    // A deliberate sign-out is not a session that ended.
    Effect.tap(() => Effect.sync(forgetSignedIn))
  )
).pipe(Atom.setIdleTTL(0))

/**
 * Replace the owner's recovery codes (`POST /identity/codes`). Needs a recent verification.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const codesAtom = identityRuntime.fn<void>()(() => owner.codes({ payload: {} }).pipe(Endpoint.declared)).pipe(
  Atom.setIdleTTL(0)
)

/**
 * Read the request behind a pairing code (`POST /identity/inspect`).
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const inspectAtom = identityRuntime.fn<string>()((code) =>
  owner.inspect({ payload: { code } }).pipe(Endpoint.declared)
)
  .pipe(Atom.setIdleTTL(0))

/**
 * Approve a reviewed pairing (`POST /identity/approve`).
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const approveAtom = identityRuntime.fn<string>()((code) =>
  owner.approve({ payload: { code } }).pipe(Endpoint.declared)
)
  .pipe(Atom.setIdleTTL(0))
