/**
 * Handlers for the owner's account controls on Home: sessions, credentials, paired clients, invitations and shares.
 * `OwnerSession` admits the owner and `FreshSignIn` guards every change, so a refusal here is never a lost session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityOwner } from "@envoyos/api/Identity"
import { CurrentActor } from "@envoyos/api/Security"
import { listActive } from "@envoyos/applications/Registry"
import { listDevices, reviewPairing, revokeDevice, rotateDevice } from "@envoyos/identity/access/Devices"
import {
  disableGuest,
  invite,
  listInvitations,
  resetDemo,
  settleInvitation
} from "@envoyos/identity/access/Invitations"
import { audit, type Call } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { replaceRecoveryCodes } from "@envoyos/identity/passkeys/index"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { events, families, vault } from "@envoyos/identity/Schema"
import { familyCookie, resolve } from "@envoyos/identity/Sessions"
import * as Bindings from "@envoyos/integrations/Bindings"
import { invite as emailInvite } from "@envoyos/notifications/Invitations"
import {
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Reauthorize,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { shares, shareUploads } from "@envoyos/sharing/Schema"
import { createShare, revokeShare } from "@envoyos/sharing/Shares"
import { and, desc, eq, gt, isNotNull } from "drizzle-orm"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { credentialFields } from "./CredentialInventory.ts"
import { declareOnly, refusedAs, setCookie } from "./HomeSession.ts"
import { sharedResource } from "./SharedResources.ts"

// Lists run without a fresh sign-in, so only changes may ask for one.
const declared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized
)
const freshDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized,
  FreshSignInRequired
)
const mailDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized,
  FreshSignInRequired,
  Reauthorize
)
const forbidden = refusedAs(() => new Forbidden())
const missing = refusedAs(() => new Missing())
const done = { ok: true } as const

// The handler resolves the cookie again to learn which session family the caller holds.
const currentSession = Effect.fnUntraced(function*(call: Call) {
  const request = yield* HttpServerRequest.HttpServerRequest

  return yield* resolve(call, request.cookies[familyCookie])
})

/**
 * Serves the owner's account controls.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ownerAccountRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const owned = <A, E, R>(work: (call: Call, id: string) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(CurrentActor, ({ id }) => transact(apps, (call) => work(call, id)))
  const installed = <A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) =>
    transact(apps, (call) => Effect.flatMap(listActive(call), (installed) => work({ ...call, installed })))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityOwner),
    "identityOwner",
    (handlers) =>
      handlers.handleAll({
        sessions: () =>
          transact(apps, (call) =>
            call.tx.select({
              id: families.id,
              subject: families.subject,
              verified: families.verified,
              expires: families.expires
            }).from(families).where(gt(families.expires, call.now))).pipe(declared),
        audit: () =>
          transact(apps, (call) => call.tx.select().from(events).orderBy(desc(events.at)).limit(100)).pipe(declared),
        passkeys: () =>
          owned((call, id) =>
            call.tx.select({ id: credentials.id }).from(credentials).where(eq(credentials.subject, id))
          )
            .pipe(declared),
        vault: () =>
          owned((call, id) => call.tx.select(credentialFields).from(vault).where(eq(vault.owner, id))).pipe(declared),
        shares: () =>
          transact(apps, (call) =>
            call.tx.select({
              id: shares.id,
              app: shares.app,
              resourceId: shares.resourceId,
              resourceType: shares.resourceType,
              indexPublic: shares.indexPublic,
              maxFiles: shares.maxFiles,
              maxBytes: shares.maxBytes,
              audience: shares.audience,
              guestId: shares.guestId,
              actions: shares.actions,
              uses: shares.uses,
              expiresAt: shares.expiresAt,
              revokedAt: shares.revokedAt
            }).from(shares)).pipe(declared),
        uploads: ({ payload }) =>
          transact(apps, (call) => call.tx.select().from(shareUploads).where(eq(shareUploads.shareId, payload.id)))
            .pipe(declared),
        devices: () => transact(apps, listDevices).pipe(forbidden, declared),
        invitations: () => installed(listInvitations).pipe(forbidden, declared),
        "share-create": ({ payload }) =>
          transact(
            apps,
            (call) =>
              Effect.flatMap(
                listActive(call),
                (installed) => createShare(call, payload, sharedResource(call, installed))
              )
          )
            .pipe(forbidden, declared),
        "share-revoke": ({ payload }) =>
          transact(apps, (call) => revokeShare(call, payload)).pipe(
            Effect.map(({ id }) => ({ id, revoked: true as const })),
            missing,
            declared
          ),
        codes: () => transact(apps, replaceRecoveryCodes).pipe(forbidden, freshDeclared),
        "passkey-remove": ({ payload }) =>
          owned((call, id) =>
            Effect.gen(function*() {
              const [account] = yield* call.tx.select({ password: isNotNull(owner.passwordHash) }).from(owner).for(
                "update"
              )
              const enrolled = yield* call.tx.select({ id: credentials.id }).from(credentials).where(
                eq(credentials.subject, id)
              )
              if (!enrolled.some((row) => row.id === payload.id)) return yield* new Missing()

              // The owner must keep a way to sign in.
              if (!account?.password && enrolled.length < 2) return yield* new Forbidden()

              yield* call.tx.delete(credentials).where(eq(credentials.id, payload.id))
              yield* call.tx.delete(families).where(eq(families.subject, id))
              yield* audit(call, "passkey-remove", id)
            })
          ).pipe(
            Effect.andThen(setCookie(familyCookie, "", "0 seconds")),
            Effect.as(done),
            freshDeclared
          ),
        "vault-rotate": Effect.fnUntraced(
          function*() {
            const service = yield* Credentials

            return yield* transact(apps, service.rotate)
          },
          forbidden,
          freshDeclared
        ),
        terminate: ({ payload }) =>
          transact(apps, (call) =>
            Effect.gen(function*() {
              const session = yield* currentSession(call)

              yield* call.tx.delete(families).where(eq(families.id, payload.id))
              yield* audit(call, "terminate", payload.id)

              return session?.id === payload.id
            })).pipe(
              Effect.tap((own) => own ? setCookie(familyCookie, "", "0 seconds") : Effect.void),
              Effect.as(done),
              freshDeclared
            ),
        "vault-resume": ({ payload }) =>
          owned((call, id) =>
            Effect.gen(function*() {
              const [row] = yield* call.tx.update(vault).set({ suspended: false }).where(
                and(eq(vault.id, payload.id), eq(vault.owner, id), eq(vault.suspended, true))
              ).returning({ id: vault.id })
              if (!row) return yield* new Missing()

              yield* audit(call, "credential.resume", row.id)
              return row
            })
          ).pipe(freshDeclared),
        "binding-revoke": ({ payload }) =>
          owned((call, id) =>
            Bindings.revoke({ owner: id, apps, fresh: true, trace: call.traceId }, payload.id, payload.revision)
          ).pipe(
            Effect.as({ revoked: true } as const),
            Effect.mapError((error) => Failure.integration(error) ?? error),
            freshDeclared
          ),
        inspect: ({ payload }) =>
          transact(apps, (call) => reviewPairing(call, payload, false)).pipe(missing, freshDeclared),
        approve: ({ payload }) =>
          transact(apps, (call) => reviewPairing(call, payload, true)).pipe(missing, freshDeclared),
        rotate: ({ payload }) => transact(apps, (call) => rotateDevice(call, payload)).pipe(missing, freshDeclared),
        revoke: ({ payload }) => transact(apps, (call) => revokeDevice(call, payload)).pipe(missing, freshDeclared),
        invite: ({ payload }) => installed((call) => invite(call, payload)).pipe(forbidden, freshDeclared),
        "email-invite": ({ payload }) => installed((call) => emailInvite(call, payload)).pipe(forbidden, mailDeclared),
        confirm: ({ payload }) =>
          installed((call) => settleInvitation(call, "confirm", payload)).pipe(missing, freshDeclared),
        cancel: ({ payload }) =>
          transact(apps, (call) => settleInvitation(call, "cancel", payload)).pipe(missing, freshDeclared),
        reset: ({ payload }) => transact(apps, (call) => resetDemo(call, payload)).pipe(missing, freshDeclared),
        disable: ({ payload }) => transact(apps, (call) => disableGuest(call, payload)).pipe(missing, freshDeclared)
      })
  )

  return { group: identityOwner, layer }
}
