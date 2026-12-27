/**
 * Connected accounts: the list, provider sign-in and the writes on one account.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import {
  type Authorize,
  consentOrigins,
  type PostHog,
  type Rename,
  type TokenConnection
} from "@envoyos/protocol/Integrations"
import type { ImportApi } from "@envoyos/protocol/OpenApi"
import type { ApiSignIn, Discovery } from "@envoyos/protocol/OpenApiOAuth"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Account } from "../model/account.ts"
import { consentUrl } from "../model/consentUrl.ts"

/**
 * Every connected account of the owner, active or not.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accountsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "connections", {
    reactivityKeys: queryKeys.connections.list,
    timeToLive: "1 minute"
  }),
  (accounts): ReadonlyArray<Account> => accounts
)

/**
 * OAuth client registrations per provider, with the settings each one still misses.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const registrationsAtom = EnvoyosApiClient.query("integrations", "registrations", {
  reactivityKeys: queryKeys.connections.list,
  timeToLive: "5 minutes"
})

/**
 * Start provider consent for a new or reconnected account. Succeeds with the provider's sign-in URL once it passed
 * `consentUrl` for the provider's trusted origin.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const oauthConsent = EnvoyosApiClient.runtime.fn<typeof Authorize.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient
    const { url } = yield* client.integrations.oauth({ payload }).pipe(endpointWrite([]))
    const consent: string | undefined = yield* consentUrl(url, consentOrigins[payload.provider ?? "google"])

    return consent
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Save an account that signs in with a personal API key. Succeeds with the account's ID.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const saveToken = EnvoyosApiClient.runtime.fn<typeof TokenConnection.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.token({ payload }).pipe(
      endpointWrite(queryKeys.connections.list),
      Effect.map(({ id }): string => id)
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Save a PostHog account for its regional or private origin. Succeeds with the account's ID.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const connectPosthog = EnvoyosApiClient.runtime.fn<typeof PostHog.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.posthog({ payload }).pipe(
      endpointWrite(queryKeys.connections.list),
      Effect.map(({ id }): string => id)
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Connect the EnvoyOS workspace as an account. Succeeds with the account's ID.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const connectWorkspace = EnvoyosApiClient.runtime.fn<void>()(
  Effect.fnUntraced(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.workspace().pipe(
      endpointWrite(queryKeys.connections.list),
      Effect.map(({ id }): string => id)
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Rename one account. Its description stays as it is.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const renameAccount = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<typeof Rename.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.label({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.connections.changed(id)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Check one account's access without sending anything to the provider's users.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const testAccount = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.test({ params: { id } }).pipe(
        endpointWrite(queryKeys.connections.changed(id)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Disconnect one account. Its app access stops, so the bindings change too.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const disconnectAccount = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.disconnect({ params: { id } }).pipe(
        endpointWrite([...queryKeys.connections.changed(id), ...queryKeys.bindings.invalidate]),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Import tools from an OpenAPI document, with a key when the document needs one. Succeeds with the new account.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const importOpenApi = EnvoyosApiClient.runtime.fn<typeof ImportApi.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.importOpenApi({ payload }).pipe(
      endpointWrite([...queryKeys.connections.list, ...queryKeys.tools.list])
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Check an API's OAuth endpoints and how a client can register with them.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const discoverApi = EnvoyosApiClient.runtime.fn<typeof Discovery.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.discoverApi({ payload }).pipe(endpointWrite([]))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * The input of {@link authorizeApi}. `reviewed` is the sign-in origin the owner saw, and the returned URL must stay
 * on it. A reconnection has none.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ApiSignInRequest {
  readonly signIn: typeof ApiSignIn.Type
  readonly reviewed?: string | undefined
}

/**
 * Where {@link authorizeApi} leaves the owner: the provider's sign-in URL.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ApiSignInResult = { readonly url: string }

/**
 * Start OAuth sign-in for an imported API. Succeeds with the sign-in URL.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const authorizeApi = EnvoyosApiClient.runtime.fn<ApiSignInRequest>()(
  Effect.fnUntraced(function*({ signIn, reviewed }) {
    const client = yield* EnvoyosApiClient
    const { url } = yield* client.integrations.authorizeApi({ payload: signIn }).pipe(endpointWrite([]))

    return yield* consentUrl(url, "reconnect" in signIn ? undefined : reviewed ?? "").pipe(
      Effect.map((consent): ApiSignInResult => ({ url: consent }))
    )
  })
).pipe(Atom.setIdleTTL(0))
