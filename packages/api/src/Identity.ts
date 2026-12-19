/**
 * Identity endpoints on the Home and share origins, one per operation. Every group carries `IdentityGate`, which
 * requires a same-origin JSON request on the right host and charges the operation's attempt limit. Each endpoint is
 * named after its operation, because the gate reads the limit bucket from the endpoint name. The gate is added last,
 * so it runs before the session middleware and records a deny row when that middleware refuses the caller.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  AuditRecord,
  Begin,
  BindingRevision,
  Challenge,
  Claim,
  Claimed,
  CredentialRecord,
  Demo,
  DemoView,
  DomainHandoff,
  DomainStep,
  Done,
  Enrollment,
  Finish,
  PasskeyRecord,
  PasskeyTarget,
  PasswordRequest,
  RecoveryCodes,
  SessionRecord,
  Target,
  VaultRotation
} from "@envoyos/protocol/Identity"
import {
  DeviceList,
  DeviceTarget,
  Pair,
  Pairing,
  PairingCode,
  PairingRequest,
  Poll,
  PollResult,
  Rotated,
  TerminalCommand,
  TerminalSnapshot
} from "@envoyos/protocol/IdentityDevices"
import {
  Confirm,
  Disable,
  Disabled,
  EmailInvitation,
  EmailInvite,
  Invitation,
  InvitationList,
  InvitationTarget,
  Invite,
  VerifyInvite,
  VerifyInviteResult
} from "@envoyos/protocol/IdentityInvitations"
import {
  ShareAccess,
  ShareAccessResult,
  ShareCreated,
  ShareGrant as Grant,
  ShareOptions,
  ShareRecord,
  ShareRedeem,
  ShareRevoked,
  ShareTarget,
  ShareUploadRecord
} from "@envoyos/protocol/Sharing"
import { FreshSignInRequired, Reauthorize, Unauthorized } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import {
  DeviceBearer,
  FreshSignIn,
  IdentityGate,
  MemberSession,
  OwnerSession,
  Public,
  ShareGrant,
  Surface
} from "./Security.ts"

// The gate requires a JSON body, so an operation without input still sends an empty object.
const empty = Schema.Struct({})

// A refused sign-in or proof on a public endpoint: the caller presented no valid credential.
const ceremonyErrors = [...error, Unauthorized] as const

const familyCookie = "Reads the `__Host-workspace` Home session cookie. Send JSON from the Home origin."

/**
 * Passkey and password ceremonies and mailed invitation proofs. Anyone may start them on the Home origin.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityCeremony = HttpApiGroup.make("identityCeremony").add(
  HttpApiEndpoint.post("begin", "/identity/begin", { payload: Begin, success: Challenge, error: ceremonyErrors })
    .annotate(OpenApi.Summary, "Start a passkey ceremony"),
  HttpApiEndpoint.post("finish", "/identity/finish", { payload: Finish, success: Enrollment, error: ceremonyErrors })
    .annotate(OpenApi.Summary, "Finish a passkey ceremony and sign in"),
  HttpApiEndpoint.post("password", "/identity/password", {
    payload: PasswordRequest,
    success: Enrollment,
    error: [...ceremonyErrors, FreshSignInRequired]
  }).annotate(OpenApi.Summary, "Sign in, set up or change the owner password"),
  HttpApiEndpoint.post("verify-invite", "/identity/verify-invite", {
    payload: VerifyInvite,
    success: VerifyInviteResult,
    error: ceremonyErrors
  }).annotate(OpenApi.Summary, "Send or check the code for a mailed invitation")
).middleware(Public).middleware(IdentityGate).annotate(
  OpenApi.Description,
  "Public. A completed ceremony sets the `__Host-workspace` Home session cookie."
)

/**
 * The proof exchange of a domain move, answered on the proposed hosts.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const domainHandoff = HttpApiGroup.make("domainHandoff").add(
  HttpApiEndpoint.post("domain", "/identity/domain", {
    payload: DomainHandoff,
    success: DomainStep,
    error: ceremonyErrors
  }).annotate(OpenApi.Summary, "Exchange a domain move proof on the proposed host")
).middleware(Public).middleware(IdentityGate).annotate(
  OpenApi.Description,
  "Public. The proof binds the request to one reviewed move, owner and step."
)

/**
 * Actions of any signed-in account on Home.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityAccount = HttpApiGroup.make("identityAccount").add(
  HttpApiEndpoint.post("logout", "/identity/logout", { payload: empty, success: Done, error })
    .annotate(OpenApi.Summary, "End the current Home session"),
  HttpApiEndpoint.post("claim", "/identity/claim", { payload: Claim, success: Claimed, error })
    .annotate(OpenApi.Summary, "Bind an invitation to the signed-in guest"),
  HttpApiEndpoint.post("demo", "/identity/demo", { payload: Demo, success: DemoView, error })
    .annotate(OpenApi.Summary, "Read or add a guest's demo records")
).middleware(MemberSession).middleware(IdentityGate).annotate(Surface, "family").annotate(
  OpenApi.Description,
  familyCookie
)

/**
 * The owner's sessions, credentials, paired clients, invitations and shares. Changes need a recent verification.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityOwner = HttpApiGroup.make("identityOwner").add(
  HttpApiEndpoint.post("sessions", "/identity/sessions", {
    payload: empty,
    success: Schema.Array(SessionRecord),
    error
  }).annotate(OpenApi.Summary, "List active Home sessions"),
  HttpApiEndpoint.post("audit", "/identity/audit", { payload: empty, success: Schema.Array(AuditRecord), error })
    .annotate(OpenApi.Summary, "List the latest 100 identity decisions"),
  HttpApiEndpoint.post("passkeys", "/identity/passkeys", {
    payload: empty,
    success: Schema.Array(PasskeyRecord),
    error
  }).annotate(OpenApi.Summary, "List the owner's passkeys"),
  HttpApiEndpoint.post("vault", "/identity/vault", { payload: empty, success: Schema.Array(CredentialRecord), error })
    .annotate(OpenApi.Summary, "List vault credentials and what uses them"),
  HttpApiEndpoint.post("shares", "/identity/shares", { payload: empty, success: Schema.Array(ShareRecord), error })
    .annotate(OpenApi.Summary, "List share grants"),
  HttpApiEndpoint.post("uploads", "/identity/uploads", {
    payload: Target,
    success: Schema.Array(ShareUploadRecord),
    error
  }).annotate(OpenApi.Summary, "List what viewers sent through one share"),
  HttpApiEndpoint.post("devices", "/identity/devices", { payload: empty, success: DeviceList, error })
    .annotate(OpenApi.Summary, "List paired clients"),
  HttpApiEndpoint.post("invitations", "/identity/invitations", { payload: empty, success: InvitationList, error })
    .annotate(OpenApi.Summary, "List invitations"),
  HttpApiEndpoint.post("share-create", "/identity/share-create", {
    payload: ShareOptions,
    success: ShareCreated,
    error
  })
    .annotate(OpenApi.Summary, "Create a share grant"),
  HttpApiEndpoint.post("share-revoke", "/identity/share-revoke", { payload: ShareTarget, success: ShareRevoked, error })
    .annotate(OpenApi.Summary, "Revoke a share grant"),
  HttpApiEndpoint.post("codes", "/identity/codes", { payload: empty, success: RecoveryCodes, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Replace the recovery codes"),
  HttpApiEndpoint.post("passkey-remove", "/identity/passkey-remove", { payload: PasskeyTarget, success: Done, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Remove a passkey and end every owner session"),
  HttpApiEndpoint.post("vault-rotate", "/identity/vault-rotate", { payload: empty, success: VaultRotation, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Re-encrypt one credential with the current vault key"),
  HttpApiEndpoint.post("terminate", "/identity/terminate", { payload: Target, success: Done, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "End one Home session"),
  HttpApiEndpoint.post("vault-resume", "/identity/vault-resume", { payload: Target, success: Target, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Resume a credential that restore suspended"),
  HttpApiEndpoint.post("binding-revoke", "/identity/binding-revoke", {
    payload: BindingRevision,
    success: Schema.Struct({ revoked: Schema.Literal(true) }),
    error
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Revoke an app's integration binding"),
  HttpApiEndpoint.post("inspect", "/identity/inspect", { payload: PairingCode, success: PairingRequest, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Review a pending pairing"),
  HttpApiEndpoint.post("approve", "/identity/approve", { payload: PairingCode, success: PairingRequest, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Approve a pending pairing"),
  HttpApiEndpoint.post("rotate", "/identity/rotate", { payload: DeviceTarget, success: Rotated, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Replace a paired client's token"),
  HttpApiEndpoint.post("revoke", "/identity/revoke", { payload: DeviceTarget, success: DeviceTarget, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Revoke a paired client"),
  HttpApiEndpoint.post("invite", "/identity/invite", { payload: Invite, success: Invitation, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Create an invitation"),
  HttpApiEndpoint.post("email-invite", "/identity/email-invite", {
    payload: EmailInvite,
    success: EmailInvitation,
    // The mail provider's credential is suspended until the owner reconnects it.
    error: [...error, Reauthorize]
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Mail an invitation"),
  HttpApiEndpoint.post("confirm", "/identity/confirm", { payload: Confirm, success: InvitationTarget, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Confirm a claimed invitation"),
  HttpApiEndpoint.post("cancel", "/identity/cancel", { payload: InvitationTarget, success: InvitationTarget, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Cancel an invitation"),
  HttpApiEndpoint.post("reset", "/identity/reset", { payload: InvitationTarget, success: InvitationTarget, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Clear a demo invitation's records"),
  HttpApiEndpoint.post("disable", "/identity/disable", { payload: Disable, success: Disabled, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Disable a guest")
).middleware(OwnerSession).middleware(IdentityGate).annotate(Surface, "family").annotate(
  OpenApi.Description,
  "Owner only. " + familyCookie
)

/**
 * Pairing of delegated clients and the paired terminal's read-only snapshots. Clients outside a browser send no
 * `Origin`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityDevice = HttpApiGroup.make("identityDevice").add(
  HttpApiEndpoint.post("pair", "/identity/pair", { payload: Pair, success: Pairing, error })
    .middleware(Public).annotate(OpenApi.Summary, "Ask to pair a client"),
  HttpApiEndpoint.post("poll", "/identity/poll", { payload: Poll, success: PollResult, error })
    .middleware(Public).annotate(OpenApi.Summary, "Poll a pending pairing for its token"),
  HttpApiEndpoint.post("terminal", "/identity/terminal", {
    payload: TerminalCommand,
    success: TerminalSnapshot,
    error
  }).middleware(DeviceBearer).annotate(OpenApi.Summary, "Read a terminal snapshot or revoke the terminal")
).middleware(IdentityGate).annotate(
  OpenApi.Description,
  "Pairing is public: the poll secret travels in the body. The terminal sends its paired bearer token."
)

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
    error
  }).middleware(ShareGrant).annotate(OpenApi.Summary, "Check, read or add to a redeemed share")
).middleware(IdentityGate).annotate(
  OpenApi.Description,
  "Share origin only. Redemption sets `__Host-resource` or `__Host-uploader`. Send the share session in `x-share`."
)
