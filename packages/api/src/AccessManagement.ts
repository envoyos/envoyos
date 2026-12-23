/**
 * The owner's access changes that the access lists have no row action for: passkeys, Home sessions, device tokens,
 * the vault key, invitations and owner-created shares. They live beside the lists under `/system/access`, so every
 * owner access record has one surface. Home keeps only the ceremonies it runs: recovery codes and pairing review.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Done, PasskeyRecord, PasskeyTarget, Target, VaultRotation } from "@envoyos/protocol/Identity"
import { DeviceTarget, Rotated } from "@envoyos/protocol/IdentityDevices"
import { EmailInvitation, EmailInvite, Invitation, Invite } from "@envoyos/protocol/IdentityInvitations"
import { ShareCreated, ShareOptions, ShareUploadRecord } from "@envoyos/protocol/Sharing"
import { Reauthorize } from "@envoyos/sdk/Errors"
import { ShareId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

/**
 * Owner access changes on the API host. Every change needs a recent verification, except creating a share.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const accessManagement = HttpApiGroup.make("accessManagement").add(
  HttpApiEndpoint.get("passkeys", "/passkeys", { success: Schema.Array(PasskeyRecord), error })
    .annotate(OpenApi.Summary, "List the owner's passkeys"),
  HttpApiEndpoint.post("removePasskey", "/passkeys/remove", { payload: PasskeyTarget, success: Done, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Remove a passkey and end every owner session"),
  HttpApiEndpoint.post("endSession", "/sessions/end", { payload: Target, success: Done, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "End one Home session"),
  HttpApiEndpoint.post("rotateDevice", "/devices/rotate", { payload: DeviceTarget, success: Rotated, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Replace a paired client's token"),
  HttpApiEndpoint.post("rotateCredentials", "/credentials/rotate", {
    payload: Schema.Struct({}),
    success: VaultRotation,
    error
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Re-encrypt one credential with the current vault key"),
  HttpApiEndpoint.post("invite", "/invitations", { payload: Invite, success: Invitation, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Create an invitation"),
  HttpApiEndpoint.post("emailInvite", "/invitations/email", {
    payload: EmailInvite,
    success: EmailInvitation,
    // The mail provider's credential is suspended until the owner reconnects it.
    error: [...error, Reauthorize]
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Mail an invitation"),
  HttpApiEndpoint.post("createShare", "/shares", { payload: ShareOptions, success: ShareCreated, error })
    .annotate(OpenApi.Summary, "Create a share grant"),
  HttpApiEndpoint.get("uploads", "/shares/:id/uploads", {
    params: { id: ShareId },
    success: Schema.Array(ShareUploadRecord),
    error
  }).annotate(OpenApi.Summary, "List what viewers sent through one share")
).middleware(OwnerSession).prefix("/system/access")
