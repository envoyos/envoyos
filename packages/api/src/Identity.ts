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
  Begin,
  Challenge,
  Claim,
  Claimed,
  Demo,
  DemoView,
  DomainHandoff,
  DomainStep,
  Done,
  Enrollment,
  Finish,
  PasswordRequest,
  RecoveryCodes
} from "@envoyos/protocol/Identity"
import {
  Pair,
  Pairing,
  PairingCode,
  PairingRequest,
  Poll,
  PollResult,
  TerminalCommand,
  TerminalSnapshot
} from "@envoyos/protocol/IdentityDevices"
import { VerifyInvite, VerifyInviteResult } from "@envoyos/protocol/IdentityInvitations"
import { FreshSignInRequired, Unauthorized } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { DeviceBearer, FreshSignIn, IdentityGate, MemberSession, OwnerSession, Public, Surface } from "./Security.ts"

// The gate requires a JSON body, so an operation without input still sends an empty object.
const empty = Schema.Struct({})

// A refused sign-in or proof on a public endpoint: the caller presented no valid credential.
const ceremonyErrors = [...error, Unauthorized] as const

// Adding a passkey and changing the password also need a recent verification.
const freshErrors = [...ceremonyErrors, FreshSignInRequired] as const

const familyCookie = "Reads the `__Host-workspace` Home session cookie. Send JSON from the Home origin."

/**
 * Passkey and password ceremonies and mailed invitation proofs. Anyone may start them on the Home origin.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityCeremony = HttpApiGroup.make("identityCeremony").add(
  HttpApiEndpoint.post("begin", "/identity/begin", { payload: Begin, success: Challenge, error: freshErrors })
    .annotate(OpenApi.Summary, "Start a passkey ceremony"),
  HttpApiEndpoint.post("finish", "/identity/finish", { payload: Finish, success: Enrollment, error: ceremonyErrors })
    .annotate(OpenApi.Summary, "Finish a passkey ceremony and sign in"),
  HttpApiEndpoint.post("password", "/identity/password", {
    payload: PasswordRequest,
    success: Enrollment,
    error: freshErrors
  }).annotate(OpenApi.Summary, "Sign in, set up or change the owner password"),
  // Home calls this on each load, because no other request there goes to its own origin.
  HttpApiEndpoint.post("renew", "/identity/renew", { payload: empty, success: Done, error: ceremonyErrors })
    .annotate(OpenApi.Summary, "Keep the owner's Home session cookie from expiring"),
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
 * The ceremonies the owner runs on Home: replacing recovery codes and reviewing a pairing. New
 * codes need a recent verification. The owner's access lists and every other access change live under `/system/access`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const identityOwner = HttpApiGroup.make("identityOwner").add(
  HttpApiEndpoint.post("codes", "/identity/codes", { payload: empty, success: RecoveryCodes, error })
    .middleware(FreshSignIn).annotate(OpenApi.Summary, "Replace the recovery codes"),
  HttpApiEndpoint.post("inspect", "/identity/inspect", { payload: PairingCode, success: PairingRequest, error })
    .annotate(OpenApi.Summary, "Review a pending pairing"),
  HttpApiEndpoint.post("approve", "/identity/approve", { payload: PairingCode, success: PairingRequest, error })
    .annotate(OpenApi.Summary, "Approve a pending pairing")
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
