/**
 * Endpoints that confirm the signed-in owner again before a sensitive change. A confirmation refreshes the session
 * that asked, so the owner stays signed in and every app session of it counts as recently verified. A wrong password
 * or passkey answers `Invalid` with the field, never `Unauthorized`, which would sign the browser out.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Challenge, Confirmation, Done } from "@envoyos/protocol/Identity"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { FreshSignIn, IdentityGate, OwnerSession, Surface } from "./Security.ts"

const empty = Schema.Struct({})

/**
 * Confirms the owner from Console on the API host, with the session's `x-csrf` proof. `confirm-check` answers
 * `FreshSignInRequired` when a sensitive request would, for a download that the browser opens as a link.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const systemConfirm = HttpApiGroup.make("systemConfirm").add(
  HttpApiEndpoint.get("confirm-check", "/system/confirm", { success: Done, error }).middleware(FreshSignIn)
    .annotate(OpenApi.Summary, "Check that the owner confirmed recently"),
  HttpApiEndpoint.post("confirm-begin", "/system/confirm/begin", { payload: empty, success: Challenge, error })
    .annotate(OpenApi.Summary, "Start a passkey check of the signed-in owner"),
  HttpApiEndpoint.post("confirm", "/system/confirm", { payload: Confirmation, success: Done, error })
    .annotate(OpenApi.Summary, "Confirm the signed-in owner with a password or a passkey")
).middleware(OwnerSession)

/**
 * Confirms the owner on the Home origin, where the account pages hold only the Home session.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityConfirm = HttpApiGroup.make("identityConfirm").add(
  HttpApiEndpoint.post("confirm-begin", "/identity/confirm/begin", { payload: empty, success: Challenge, error })
    .annotate(OpenApi.Summary, "Start a passkey check of the signed-in owner on Home"),
  HttpApiEndpoint.post("confirm", "/identity/confirm", { payload: Confirmation, success: Done, error })
    .annotate(OpenApi.Summary, "Confirm the signed-in owner on Home with a password or a passkey")
).middleware(OwnerSession).middleware(IdentityGate).annotate(Surface, "family").annotate(
  OpenApi.Description,
  "Owner only. Reads the `__Host-workspace` Home session cookie. Send JSON from the Home origin."
)
