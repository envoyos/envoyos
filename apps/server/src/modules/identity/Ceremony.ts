/**
 * Handlers for the public sign-in ceremonies, the domain move handshake and the actions of any signed-in Home
 * account.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { domainHandoff, identityAccount, identityCeremony } from "@envoyos/api/Identity"
import { withInstalled } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { suspendAccess } from "@envoyos/identity/access/index"
import { claim } from "@envoyos/identity/access/Invitations"
import { type Actor, audit } from "@envoyos/identity/Contract"
import { beginCeremony, finishCeremony, spendChallenge } from "@envoyos/identity/passkeys/index"
import { applyPassword, PasswordBusy, provePassword } from "@envoyos/identity/passkeys/Password"
import { families, flows, vault } from "@envoyos/identity/Schema"
import { cookieAge, familyCookie, login, resolve } from "@envoyos/identity/Sessions"
import { verifyInvite } from "@envoyos/notifications/Invitations"
import { Challenge, type Enrollment } from "@envoyos/protocol/Identity"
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
import { suspendShares } from "@envoyos/sharing/shares/Suspension"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Request.ts"
import { domainAccess } from "../system/DomainAccess.ts"
import { DemoRecords } from "./DemoRecords.ts"
import { declareOnly, type HomeSession, homeTransaction, renewCookie, setCookie, setHeader } from "./HomeSession.ts"
import { decodePortrait, savePortrait } from "./PublicProfile.ts"

// The gate adds `Forbidden`. A refused ceremony or proof answers `Unauthorized`: no credential was valid.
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

/**
 * The hasher answers busy before it checks the password, so the caller retries and no denial is recorded.
 *
 * @internal
 */
export const hasherBusy = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.catchIf(
    effect,
    (error): error is Extract<E, PasswordBusy> => error instanceof PasswordBusy,
    () => setHeader("retry-after", "1").pipe(Effect.andThen(Effect.fail(new Unavailable())))
  )

type SignIn = {
  readonly login?: Actor
  readonly bootstrap?: boolean
  readonly changed?: boolean
  readonly recover?: boolean
  readonly result: {
    readonly id: string
    readonly kind: Actor["kind"]
    readonly codes?: ReadonlyArray<string> | undefined
  }
}

const enrollment = ({ id, kind, codes }: SignIn["result"]): typeof Enrollment.Type => ({
  id,
  kind,
  ...(codes ? { codes } : {})
})

/**
 * Applies what a completed ceremony implies, then rotates the Home session. A password change ends the other owner
 * sessions, and recovery ends every session, suspends every credential and revokes delegated access and shares.
 */
const complete = Effect.fnUntraced(function*(
  session: HomeSession | undefined,
  signIn: SignIn,
  portrait: string | undefined
) {
  const tx = yield* CurrentTransaction

  const signedIn = signIn.login
  if (!signedIn) return enrollment(signIn.result)

  // Bootstrap enrolls the owner, never a guest.
  if (signIn.bootstrap && portrait !== undefined && signedIn.kind === "owner") {
    yield* savePortrait(signedIn.id, portrait)
  }
  if (signIn.changed) yield* tx.delete(families).where(eq(families.subject, signedIn.id))
  if (signIn.recover) {
    yield* tx.delete(flows)
    yield* tx.delete(families)
    yield* tx.update(vault).set({ suspended: true })
    yield* suspendAccess()
    yield* suspendShares()
  }

  const request = yield* HttpServerRequest.HttpServerRequest
  const token = yield* login(signedIn, session ? request.cookies[familyCookie] : undefined)
  yield* setCookie(familyCookie, token, cookieAge(signedIn.kind))

  return enrollment(signIn.result)
})

/**
 * Serves the passkey and password ceremonies and the mailed invitation proof.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ceremonyRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const recovery = config.role === "recovery"

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityCeremony),
    "identityCeremony",
    (handlers) =>
      handlers.handleAll({
        begin: ({ payload }) =>
          homeTransaction(apps, () =>
            Effect.gen(function*() {
              const { result } = yield* withInstalled(beginCeremony(payload, payload.expect))

              // WebAuthn options leave unset fields `undefined`, which JSON drops and `Schema.Json` rejects. The server
              // built these options, so options that do not decode are a defect.
              return yield* Schema.decodeUnknownEffect(Challenge)(JSON.parse(JSON.stringify(result))).pipe(Effect.orDie)
            })).pipe(freshDeclared),
        finish: ({ payload }) =>
          // The challenge is spent in its own transaction, so a response that fails verification cannot retry it.
          homeTransaction(apps, () => withInstalled(spendChallenge(payload))).pipe(
            Effect.flatMap((spent) =>
              homeTransaction(apps, (session) =>
                Effect.gen(function*() {
                  const result = yield* withInstalled(finishCeremony(spent, payload.expect))

                  // A passkey of the other account kind recorded a denial, which must commit.
                  return "denied" in result ? undefined : yield* complete(session, result, undefined)
                }))
            )
          ).pipe(
            Effect.flatMap((result) => result ? Effect.succeed(result) : Effect.fail(new Unauthorized())),
            declared
          ),
        password: Effect.fnUntraced(
          function*({ payload }) {
            // The recovery server only restores the owner, and the main server never restores.
            if (recovery !== (payload.mode === "restore")) return yield* new Forbidden()

            if (payload.mode === "change") {
              const actor = yield* homeTransaction(apps, (session) => Effect.succeed(session?.actor))
              if (actor?.kind !== "owner") return yield* new Unauthorized()
              if (!actor.fresh) return yield* new FreshSignInRequired()
            }

            // Hash and decode before the transaction so neither holds a pooled connection.
            const proof = yield* provePassword(payload, payload.expect)
            const portrait = payload.mode === "setup" && payload.avatar !== undefined
              ? yield* decodePortrait(payload.avatar)
              : undefined

            return yield* homeTransaction(apps, (session) =>
              Effect.gen(function*() {
                const signIn = yield* applyPassword(proof)

                // The isolated recovery server hands the owner back to the main server, which signs them in.
                return recovery ? enrollment(signIn.result) : yield* complete(session, signIn, portrait)
              }))
          },
          hasherBusy,
          freshDeclared
        ),
        renew: () =>
          homeTransaction(apps, (session) => renewCookie(familyCookie, session?.actor)).pipe(
            Effect.as({ ok: true } as const),
            declared
          ),
        "verify-invite": ({ payload }) =>
          homeTransaction(apps, () => withInstalled(verifyInvite(payload))).pipe(
            // The code goes out after the challenge commits.
            Effect.flatten,
            // The mail provider needs reconnecting, which the invited guest cannot do.
            Effect.catchIf((error) => error instanceof Reauthorize, () => Effect.fail(new Unavailable())),
            declared
          )
      })
  )

  return { group: identityCeremony, layer }
}

/**
 * Serves the domain move handshake on the proposed hosts.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const domainRoutes = {
  group: domainHandoff,
  layer: HttpApiBuilder.group(
    HttpApi.make("workspace").add(domainHandoff),
    "domainHandoff",
    (handlers) => handlers.handle("domain", ({ payload }) => domainAccess(payload).pipe(hasherBusy, declared))
  )
}

/**
 * Serves sign-out, invitation claims and demo records for any signed-in Home account.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const accountRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityAccount),
    "identityAccount",
    (handlers) =>
      handlers.handleAll({
        logout: Effect.fnUntraced(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest

          yield* transact(
            apps,
            Effect.gen(function*() {
              const tx = yield* CurrentTransaction
              const session = yield* resolve(request.cookies[familyCookie])
              if (!session) return

              yield* tx.delete(families).where(eq(families.id, session.id))
              yield* audit("logout", session.id)
            })
          )
          yield* setCookie(familyCookie, "", "0 seconds")

          return { ok: true } as const
        }, declared),
        claim: ({ payload }) =>
          transact(
            apps,
            withInstalled(claim(payload))
          ).pipe(declared),
        demo: ({ payload }) =>
          Effect.flatMap(DemoRecords, (store) => transact(apps, store.read(payload))).pipe(declared)
      })
  )

  return { group: identityAccount, layer }
}
