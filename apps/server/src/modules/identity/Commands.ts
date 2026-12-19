/**
 * Identity command routing and host restrictions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/api/Api"
import { listActive } from "@envoyos/applications/Registry"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { databaseReason } from "@envoyos/database/DatabaseError"
import { access, suspendAccess } from "@envoyos/identity/access/index"
import { audit, denied, Unauthorized } from "@envoyos/identity/Contract"
import { passkeys } from "@envoyos/identity/passkeys/index"
import { applyPassword, PasswordBusy, provePassword } from "@envoyos/identity/passkeys/Password"
import { families, flows, vault } from "@envoyos/identity/Schema"
import { appCookie, familyCookie, login, resolve } from "@envoyos/identity/Sessions"
import * as Bindings from "@envoyos/integrations/Bindings"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { sharing, suspendShares } from "@envoyos/sharing/Shares"
import { eq } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { retryAfter } from "../../platform/ratelimit/Sensitive.ts"
import { alphaItems, betaItems } from "../fixtures/Schema.ts"
import { dropCookie, grantCookie, resourceVersion } from "../storage/Access.ts"
import { domainAccess } from "../system/DomainAccess.ts"
import { administration } from "./Administration.ts"
import { context, cookie } from "./BrowserSession.ts"

import { resolveDocument } from "./Documents.ts"
import { savePortrait } from "./PublicProfile.ts"
import { terminal } from "./Terminal.ts"

const admin = new Set([
  "logout",
  "terminate",
  "sessions",
  "audit",
  "vault-rotate",
  "vault-resume",
  "vault",
  "uploads",
  "shares",
  "passkeys",
  "passkey-remove"
])
const reject = HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 })
const expectedKind = Schema.UndefinedOr(Schema.Literals(["owner", "guest"]))
const busy = HttpServerResponse.jsonUnsafe({ _tag: "Unavailable" }, { status: 503, headers: { "retry-after": "1" } })

/**
 * Applies sensitive operation limits before processing authenticated commands.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const commands = (config: ServerConfig) =>
  HttpApiBuilder.group(
    HttpApi.make("workspace").add(identity),
    "identity",
    (handlers) =>
      handlers.handle(
        "command",
        Effect.fnUntraced(function*({ params, payload }) {
          const op = params.operation

          if (config.role === "recovery" && op !== "password") return reject
          if (op === "password" && (config.role === "recovery") !== (payload.mode === "restore")) return reject

          const request = yield* HttpServerRequest.HttpServerRequest
          const host = request.headers.host
          const origin = "https://" + host
          const share = origin === config.branding.origins.share
          const machine = !request.headers.origin && (op === "terminal" || op === "pair" || op === "poll")
          if (
            (!machine && request.headers.origin !== origin) ||
            share !== (op === "share-access" || op === "share-redeem")
          ) return reject
          if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") return reject

          if (op === "domain") {
            return yield* domainAccess(payload).pipe(
              Effect.catch((error) => Effect.succeed(error instanceof PasswordBusy ? busy : reject))
            )
          }
          if (!share && origin !== config.branding.origins.home) return reject
          if ((op === "begin" || op === "finish") && !config.branding.passkeys) return reject

          const retry = yield* retryAfter(op).pipe(Effect.catch(() => Effect.succeed(-1)))
          if (retry < 0) return HttpServerResponse.jsonUnsafe({ _tag: "Unavailable" }, { status: 503 })
          if (retry) {
            return HttpServerResponse.jsonUnsafe(
              { _tag: "RateLimited" },
              { status: 429, headers: { "retry-after": String(retry) } }
            )
          }

          const db = yield* Database
          const previous = request.cookies[share ? appCookie("share") : familyCookie]
          const apps = config.apps.map((a) => a.id)
          const refuse = Effect.fnUntraced(function*(error: { readonly _tag: string; readonly cause?: unknown }) {
            if (error instanceof PasswordBusy) return busy
            if (error instanceof Unauthorized) {
              yield* db.transaction((tx) => Effect.gen(function*() {
                const call = yield* context(tx, request, apps)
                const session = share ? yield* resolve(call, previous, "share", host) : yield* resolve(call, previous)
                yield* audit({ ...call, actor: session?.actor }, op, "identity", "deny")
              })).pipe(Effect.orDie)
              return reject
            }
            yield* Effect.logError("identity-command-failed").pipe(
              Effect.annotateLogs({ op, reason: databaseReason(error) })
            )
            return HttpServerResponse.jsonUnsafe({ _tag: "Unavailable" }, { status: 503 })
          })

          // Home names the account kind it wants so a wrong-kind sign-in never rotates the session.
          const expect = Schema.decodeUnknownOption(expectedKind)(payload.expect)
          if (Option.isNone(expect)) return reject

          // Hash before the transaction so a slow KDF never holds a pooled connection.
          const proved = op === "password" ? yield* Effect.result(provePassword(payload, expect.value)) : undefined
          if (proved?._tag === "Failure") return yield* refuse(proved.failure)

          return yield* db.transaction((tx) => Effect.gen(function*() {
            const base = yield* context(tx, request, apps)
            if (op === "terminal") {
              if (!machine || request.headers.cookie) return reject

              return HttpServerResponse.jsonUnsafe(
                yield* terminal(base, request.headers.authorization, payload.command, config.apps, payload.options)
              )
            }

            const session = share ? yield* resolve(base, previous, "share", host) : yield* resolve(base, previous)
            const installed = [
                "begin",
                "finish",
                "confirm",
                "invite",
                "claim",
                "email-invite",
                "verify-invite",
                "invitations",
                "share-redeem",
                "share-access"
              ].includes(op)
              ? yield* listActive(base)
              : []
            const call = { ...base, actor: session?.actor, installed }

            if (op === "password" || op === "begin" || op === "finish" || op === "codes") {
              const result = op !== "password"
                ? yield* passkeys(call, op, payload, expect.value)
                : proved
                ? yield* applyPassword(call, proved.success)
                : yield* denied
              if ("denied" in result) return reject

              const response = HttpServerResponse.jsonUnsafe(result.result, {
                headers: { "cache-control": "no-store" }
              })
              if (op === "password" && config.role === "recovery") return response
              if (!("login" in result) || !result.login) return response
              if ("bootstrap" in result && result.bootstrap && payload.avatar !== undefined) {
                yield* savePortrait(call, result.login.id, payload.avatar)
              }

              if ("changed" in result && result.changed) {
                yield* tx.delete(families).where(eq(families.subject, result.login.id))
              }
              if ("recover" in result && result.recover) {
                yield* tx.delete(flows)
                yield* tx.delete(families)
                yield* tx.update(vault).set({ suspended: true })
                yield* suspendAccess(call)
                yield* suspendShares(call)
              }
              return response.pipe(cookie(familyCookie, yield* login(call, result.login, previous)))
            }

            if (op === "email-invite") return HttpServerResponse.jsonUnsafe(yield* invite(call, payload))
            if (op === "verify-invite") return HttpServerResponse.jsonUnsafe(yield* verifyInvite(call, payload))

            if (op === "binding-revoke") {
              if (
                call.actor?.kind !== "owner" || !call.actor.fresh ||
                !Schema.is(Schema.Struct({ id: Schema.String.check(Schema.isUUID()), revision: Schema.Int }))(payload)
              ) return reject

              yield* Bindings.revoke(
                { owner: call.actor.id, apps, fresh: true, trace: call.traceId },
                payload.id,
                payload.revision
              )

              return HttpServerResponse.jsonUnsafe({ revoked: true })
            }

            if (admin.has(op)) return yield* administration(call, session?.id, op, payload)

            if (op.startsWith("share-")) {
              const result = yield* sharing(
                call,
                op,
                payload,
                Effect.fnUntraced(function*(app, id, _actions, type, live, descriptor) {
                  if (descriptor) return yield* resolveDocument(installed.find((item) => item.id === app), descriptor)
                  if (type !== "text") return yield* resourceVersion(tx, app, id, type, call.now, live)
                  const table = app === "alpha" ? alphaItems : app === "beta" ? betaItems : undefined
                  if (!table || !apps.includes(app)) return undefined
                  const [row] = yield* tx.select({ message: table.message }).from(table).where(eq(table.id, id)).for(
                    "share"
                  )
                  return row?.message
                })
              )
              if ("denied" in result) return reject
              const response = HttpServerResponse.jsonUnsafe(result, {
                headers: {
                  "x-robots-tag": "noindex, nofollow"
                }
              })
              if (!("session" in result)) return response
              if ("drop" in result) {
                return response.pipe(cookie(dropCookie, request.cookies[dropCookie] ?? opaqueToken()))
              }
              if ("file" in result || "collectionId" in result) {
                return response.pipe(cookie(grantCookie, result.session, "15 minutes"))
              }
              return response
            }
            return HttpServerResponse.jsonUnsafe(yield* access(call, op, payload))
          })).pipe(Effect.catch(refuse))
        })
      )
  )
