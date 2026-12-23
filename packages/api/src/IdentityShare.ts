/**
 * Share redemption and access endpoints on the share origin. They live apart from the other identity groups so the
 * Share app bundles only the contract it calls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ShareAccess, ShareAccessResult, ShareGrant as Grant, ShareRedeem } from "@envoyos/protocol/Sharing"
import { QuotaExceeded } from "@envoyos/sdk/Errors"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { IdentityGate, Public, ShareGrant } from "./Security.ts"

/**
 * Redemption of share links and access to redeemed shares, on the share origin.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityShare = HttpApiGroup.make("identityShare").add(
  HttpApiEndpoint.post("share-redeem", "/identity/share-redeem", { payload: ShareRedeem, success: Grant, error })
    .middleware(Public).annotate(OpenApi.Summary, "Redeem a share link"),
  HttpApiEndpoint.post("share-access", "/identity/share-access", {
    payload: ShareAccess,
    success: ShareAccessResult,
    error: [...error, QuotaExceeded]
  }).middleware(ShareGrant).annotate(OpenApi.Summary, "Check, read or add to a redeemed share")
).middleware(IdentityGate).annotate(
  OpenApi.Description,
  "Share origin only. Redemption sets `__Host-resource` or `__Host-uploader`. Send the share session in `x-share`."
)
