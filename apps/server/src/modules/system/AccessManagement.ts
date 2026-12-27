/**
 * Handlers for the owner's access changes under `/system/access` that no access list row offers. `OwnerSession`
 * admits the owner and `FreshSignIn` guards the removal of a passkey.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { accessManagement } from "@envoyos/api/AccessManagement"
import type { SessionActor } from "@envoyos/api/Security"
import { listActive, withInstalled } from "@envoyos/applications/Registry"
import { CurrentTransaction, type Database } from "@envoyos/database/Database"
import { rotateDevice } from "@envoyos/identity/access/Devices"
import { invite } from "@envoyos/identity/access/Invitations"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { families } from "@envoyos/identity/Schema"
import { invite as emailInvite } from "@envoyos/notifications/Invitations"
import {
  Conflict,
  Forbidden,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Reauthorize,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { shareUploads } from "@envoyos/sharing/Schema"
import { createShare } from "@envoyos/sharing/shares/Issue"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { and, eq, isNotNull } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { HttpClient, HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import type { SqlError } from "effect/sql/SqlError"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import { declareOnly } from "../identity/HomeSession.ts"
import { sharedResource } from "../identity/SharedResources.ts"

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
const mailDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized,
  Reauthorize
)
const done = { ok: true } as const

/**
 * Serves the owner's access changes.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const accessManagementRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const owned = <A, E, R>(work: (id: OwnerId) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(currentOwner, ({ id }) => transact(apps, work(id)))
  const installed = <A, E, R>(work: Effect.Effect<A, E, R>) => transact(apps, withInstalled(work))

  // Share creation hashes a passphrase between two of these transactions.
  const shareTransact: Transact<
    EffectDrizzleQueryError | SqlError,
    SessionActor | Database | HttpClient.HttpClient | HttpServerRequest.HttpServerRequest | Credentials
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
    HttpApi.make("workspace").add(accessManagement),
    "accessManagement",
    (handlers) =>
      handlers.handleAll({
        passkeys: () =>
          owned((id) =>
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction

              return yield* tx.select({ id: credentials.id }).from(credentials).where(eq(credentials.subject, id))
            })
          ).pipe(declared),
        removePasskey: ({ payload }) =>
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
          ).pipe(Effect.as(done), declared),
        endSession: ({ payload }) =>
          owned((id) =>
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const [ended] = yield* tx.delete(families).where(
                and(eq(families.id, payload.id), eq(families.subject, id))
              ).returning({ id: families.id })
              if (!ended) return yield* new Missing()

              yield* audit("terminate", payload.id)
            })
          ).pipe(Effect.as(done), declared),
        rotateDevice: ({ payload }) => transact(apps, rotateDevice(payload)).pipe(declared),
        rotateCredentials: Effect.fnUntraced(
          function*() {
            const service = yield* Credentials

            return yield* transact(apps, service.rotate())
          },
          declared
        ),
        invite: ({ payload }) => installed(invite(payload)).pipe(declared),
        // The mail goes out after the invitation commits.
        emailInvite: ({ payload }) => installed(emailInvite(payload)).pipe(Effect.flatten, mailDeclared),
        createShare: ({ payload }) => createShare(shareTransact, payload).pipe(declared),
        uploads: ({ params }) =>
          transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction

              return yield* tx.select().from(shareUploads).where(eq(shareUploads.shareId, params.id))
            })
          ).pipe(declared)
      })
  )

  return { group: accessManagement, layer }
}
