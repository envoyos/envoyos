/**
 * Handlers for the owner's account controls on Home: sessions, credentials, paired clients, invitations and shares.
 * `OwnerSession` admits the owner and `FreshSignIn` guards every change, so a refusal here is never a lost session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityOwner } from "@envoyos/api/Identity"
import type { SessionActor } from "@envoyos/api/Security"
import { listActive, withInstalled } from "@envoyos/applications/Registry"
import { CurrentTransaction, type Database } from "@envoyos/database/Database"
import { listDevices, reviewPairing, revokeDevice, rotateDevice } from "@envoyos/identity/access/Devices"
import { disableGuest, invite, listInvitations, settleInvitation } from "@envoyos/identity/access/Invitations"
import { audit, RequestContext } from "@envoyos/identity/Contract"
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
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { shares, shareUploads } from "@envoyos/sharing/Schema"
import { createShare, revokeShare } from "@envoyos/sharing/shares/Issue"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { and, desc, eq, gt, isNotNull } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import { type HttpClient, HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import type { SqlError } from "effect/sql/SqlError"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import * as IntegrationsFailure from "../integrations/Failure.ts"
import { credentialFields } from "./CredentialInventory.ts"
import { DemoRecords } from "./DemoRecords.ts"
import { declareOnly, setCookie } from "./HomeSession.ts"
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
const done = { ok: true } as const

// The handler resolves the cookie again to learn which session family the caller holds.
const currentSession = Effect.fnUntraced(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest

  return yield* resolve(request.cookies[familyCookie])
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
  const owned = <A, E, R>(work: (id: OwnerId) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(currentOwner, ({ id }) => transact(apps, work(id)))
  const installed = <A, E, R>(work: Effect.Effect<A, E, R>) => transact(apps, withInstalled(work))

  // Share creation hashes a passphrase between two of these transactions.
  const shareTransact: Transact<
    EffectDrizzleQueryError | SqlError,
    SessionActor | Database | HttpClient.HttpClient | HttpServerRequest.HttpServerRequest
  > = (work) =>
    transact(
      apps,
      Effect.flatMap(
        listActive(),
        (installed) =>
          Effect.flatMap(
            sharedResource(installed),
            (resolve) =>
              work(resolve).pipe(Effect.updateService(RequestContext, (request) => ({ ...request, installed })))
          )
      )
    )

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityOwner),
    "identityOwner",
    (handlers) =>
      handlers.handleAll({
        sessions: () =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const { now } = yield* RequestContext
              return yield* tx.select({
                id: families.id,
                subject: families.subject,
                verified: families.verified,
                expires: families.expires
              }).from(families).where(gt(families.expires, now))
            })
          ).pipe(declared),
        audit: () =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              return yield* tx.select().from(events).orderBy(desc(events.at)).limit(100)
            })
          ).pipe(declared),
        passkeys: () =>
          owned((id) =>
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              return yield* tx.select({ id: credentials.id }).from(credentials).where(eq(credentials.subject, id))
            })
          )
            .pipe(declared),
        vault: () =>
          owned((id) => Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            return yield* tx.select(credentialFields).from(vault).where(eq(vault.owner, id))
          })).pipe(declared),
        shares: () =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              return yield* tx.select({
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
              }).from(shares)
            })
          ).pipe(declared),
        uploads: ({ payload }) =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              return yield* tx.select().from(shareUploads).where(eq(shareUploads.shareId, payload.id))
            })
          )
            .pipe(declared),
        devices: () => transact(apps, listDevices()).pipe(declared),
        invitations: () => installed(listInvitations()).pipe(declared),
        "share-create": ({ payload }) => createShare(shareTransact, payload).pipe(declared),
        "share-revoke": ({ payload }) =>
          transact(apps, revokeShare(payload)).pipe(
            Effect.map(({ id }) => ({ id, revoked: true as const })),
            declared
          ),
        codes: () => transact(apps, replaceRecoveryCodes()).pipe(freshDeclared),
        "passkey-remove": ({ payload }) =>
          owned((id) =>
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const [account] = yield* tx.select({ password: isNotNull(owner.passwordHash) }).from(owner).for(
                "update"
              )
              const enrolled = yield* tx.select({ id: credentials.id }).from(credentials).where(
                eq(credentials.subject, id)
              )
              if (!enrolled.some((row) => row.id === payload.id)) return yield* new Missing()

              // The owner must keep a way to sign in.
              if (!account?.password && enrolled.length < 2) return yield* new Forbidden()

              yield* tx.delete(credentials).where(eq(credentials.id, payload.id))
              yield* tx.delete(families).where(eq(families.subject, id))
              yield* audit("passkey-remove", id)
            })
          ).pipe(
            Effect.andThen(setCookie(familyCookie, "", "0 seconds")),
            Effect.as(done),
            freshDeclared
          ),
        "vault-rotate": Effect.fnUntraced(
          function*() {
            const service = yield* Credentials

            return yield* transact(apps, service.rotate())
          },
          freshDeclared
        ),
        terminate: ({ payload }) =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const session = yield* currentSession()

              yield* tx.delete(families).where(eq(families.id, payload.id))
              yield* audit("terminate", payload.id)

              return session?.id === payload.id
            })
          ).pipe(
            Effect.tap((own) => own ? setCookie(familyCookie, "", "0 seconds") : Effect.void),
            Effect.as(done),
            freshDeclared
          ),
        "vault-resume": ({ payload }) =>
          owned((id) =>
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const [row] = yield* tx.update(vault).set({ suspended: false }).where(
                and(eq(vault.id, payload.id), eq(vault.owner, id), eq(vault.suspended, true))
              ).returning({ id: vault.id })
              if (!row) return yield* new Missing()

              yield* audit("credential.resume", row.id)
              return row
            })
          ).pipe(freshDeclared),
        "binding-revoke": ({ payload }) =>
          owned((id) =>
            Effect.gen(function*() {
              const { traceId } = yield* RequestContext
              return yield* Bindings.revoke(
                { owner: id, apps, fresh: true, trace: traceId },
                payload.id,
                payload.revision
              )
            })
          ).pipe(
            Effect.as({ revoked: true } as const),
            Effect.mapError((error) => IntegrationsFailure.integration(error) ?? error),
            freshDeclared
          ),
        inspect: ({ payload }) => transact(apps, reviewPairing(payload, false)).pipe(freshDeclared),
        approve: ({ payload }) => transact(apps, reviewPairing(payload, true)).pipe(freshDeclared),
        rotate: ({ payload }) => transact(apps, rotateDevice(payload)).pipe(freshDeclared),
        revoke: ({ payload }) => transact(apps, revokeDevice(payload)).pipe(freshDeclared),
        invite: ({ payload }) => installed(invite(payload)).pipe(freshDeclared),
        // The mail goes out after the invitation commits.
        "email-invite": ({ payload }) => installed(emailInvite(payload)).pipe(Effect.flatten, mailDeclared),
        confirm: ({ payload }) => installed(settleInvitation("confirm", payload)).pipe(freshDeclared),
        cancel: ({ payload }) => transact(apps, settleInvitation("cancel", payload)).pipe(freshDeclared),
        reset: ({ payload }) =>
          Effect.flatMap(DemoRecords, (store) => transact(apps, store.reset(payload))).pipe(
            freshDeclared
          ),
        disable: ({ payload }) => transact(apps, disableGuest(payload)).pipe(freshDeclared)
      })
  )

  return { group: identityOwner, layer }
}
