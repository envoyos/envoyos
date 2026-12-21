/**
 * Connected accounts: the list, provider sign-in and the writes on one account.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type authorize, consentOrigins, type posthog, type tokenConnection } from "@envoyos/protocol/Integrations"
import type { importApi } from "@envoyos/protocol/OpenApi"
import { type apiSignIn, type discovery, providerSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Account } from "../model/account.ts"
import { consentUrl } from "../model/consentUrl.ts"
import { previewChange, previewRows } from "./previewFixtures.ts"

const decodeAccounts = previewRows(Account)

const decodeImported = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

const decodeSetup = Schema.decodeUnknownEffect(providerSetup)

/**
 * Every connected account of the owner, active or not.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accountsAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("integrations", "connections", {
      reactivityKeys: queryKeys.connections.list,
      timeToLive: "1 minute"
    }),
    (accounts): ReadonlyArray<Account> => accounts
  ),
  (preview, get) => preview.list(previewView("accounts"), get).pipe(Effect.flatMap(decodeAccounts))
)

/**
 * OAuth client registrations per provider, with the settings each one still misses. Preview reads its own from
 * `operator.toolPreview`.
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
 * `consentUrl` for the provider's trusted origin. Preview connects the account at once and succeeds with
 * `undefined`.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const oauthConsent = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof authorize.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient
      const { url } = yield* client.integrations.oauth({ payload }).pipe(endpointWrite([]))
      const consent: string | undefined = yield* consentUrl(url, consentOrigins[payload.provider ?? "google"])

      return consent
    })
  ),
  (payload, preview, get) =>
    previewChange(
      preview,
      get,
      payload.reconnect ? "reconnect" : "connectGoogle",
      { ...payload, ...payload.reconnect && { id: payload.reconnect } },
      [accountsAtom]
    ).pipe(Effect.as(undefined))
).pipe(Atom.setIdleTTL(0))

/**
 * Save an account that signs in with a personal API key.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const saveToken = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof tokenConnection.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.token({ payload }).pipe(
        endpointWrite(queryKeys.connections.list),
        Effect.asVoid
      )
    })
  ),
  (payload, preview, get) =>
    previewChange(preview, get, "saveToken", payload, [accountsAtom]).pipe(
      Effect.asVoid
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Save a PostHog account for its regional or private origin.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const connectPosthog = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof posthog.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.posthog({ payload }).pipe(
        endpointWrite(queryKeys.connections.list),
        Effect.asVoid
      )
    })
  ),
  (payload, preview, get) =>
    previewChange(preview, get, "connectPosthog", { ...payload, provider: "posthog" }, [accountsAtom]).pipe(
      Effect.asVoid
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Connect the EnvoyOS workspace as an account.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const connectWorkspace = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.workspace().pipe(endpointWrite(queryKeys.connections.list), Effect.asVoid)
    })
  ),
  (_, preview, get) =>
    previewChange(preview, get, "connectWorkspace", { provider: "workspace", label: "Workspace" }, [accountsAtom]).pipe(
      Effect.asVoid
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Check one account's access without sending anything to the provider's users.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const testAccount = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.integrations.test({ params: { id } }).pipe(
          endpointWrite(queryKeys.connections.changed(id)),
          Effect.asVoid
        )
      })
    ),
    (_, preview, get) =>
      previewChange(preview, get, "test", { id }, [accountsAtom]).pipe(
        Effect.asVoid
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Disconnect one account. Its app access stops, so the bindings change too.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const disconnectAccount = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.integrations.disconnect({ params: { id } }).pipe(
          endpointWrite([...queryKeys.connections.changed(id), ...queryKeys.bindings.invalidate]),
          Effect.asVoid
        )
      })
    ),
    (_, preview, get) =>
      previewChange(preview, get, "disconnect", { id }, [accountsAtom]).pipe(
        Effect.asVoid
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Import tools from an OpenAPI document, with a key when the document needs one. Succeeds with the new account.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const importOpenApi = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof importApi.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.importOpenApi({ payload }).pipe(
        endpointWrite([...queryKeys.connections.list, ...queryKeys.tools.list])
      )
    })
  ),
  (payload, preview, get) =>
    previewChange(preview, get, "importOpenApi", payload, [accountsAtom]).pipe(Effect.flatMap(decodeImported))
).pipe(Atom.setIdleTTL(0))

/**
 * Check an API's OAuth endpoints and how a client can register with them.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const discoverApi = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof discovery.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.discoverApi({ payload }).pipe(endpointWrite([]))
    })
  ),
  (payload, preview, get) => previewChange(preview, get, "discoverApi", payload).pipe(Effect.flatMap(decodeSetup))
).pipe(Atom.setIdleTTL(0))

/**
 * The input of {@link authorizeApi}. `reviewed` is the sign-in origin the owner saw, and the returned URL must stay
 * on it. A reconnection has none.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ApiSignInRequest {
  readonly signIn: typeof apiSignIn.Type
  readonly reviewed?: string | undefined
}

/**
 * Where {@link authorizeApi} leaves the owner: a provider sign-in URL, or an account preview connected at once.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ApiSignInResult = { readonly url: string } | { readonly id: string }

/**
 * Start OAuth sign-in for an imported API. Live succeeds with the sign-in URL. Preview signs in at once and succeeds
 * with the account.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const authorizeApi = previewWrite(
  EnvoyosApiClient.runtime.fn<ApiSignInRequest>()(
    Effect.fnUntraced(function*({ signIn, reviewed }) {
      const client = yield* EnvoyosApiClient
      const { url } = yield* client.integrations.authorizeApi({ payload: signIn }).pipe(endpointWrite([]))

      return yield* consentUrl(url, "reconnect" in signIn ? undefined : reviewed ?? "").pipe(
        Effect.map((consent): ApiSignInResult => ({ url: consent }))
      )
    })
  ),
  ({ signIn }, preview, get) =>
    previewChange(preview, get, "authorizeApi", signIn, [accountsAtom]).pipe(Effect.flatMap(decodeImported))
).pipe(Atom.setIdleTTL(0))
