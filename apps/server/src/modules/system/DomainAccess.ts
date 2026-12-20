/**
 * Bind short-lived move proofs to one reviewed operation, owner, hostname and step.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { audit, type Call } from "@envoyos/identity/Contract"
import { applyPassword, provePassword } from "@envoyos/identity/passkeys/Password"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, flows, sessions } from "@envoyos/identity/Schema"
import { appCookie } from "@envoyos/identity/Sessions"
import { type DomainRequest, type DomainStatus, hostsFor, pendingDomain } from "@envoyos/protocol/Domains"
import { Conflict, Forbidden, Invalid, Missing, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { and, eq, gt, isNotNull } from "drizzle-orm"
import { Array, Effect, Option } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"

import { retryAfter } from "../../platform/ratelimit/Sensitive.ts"
import { context } from "../identity/BrowserSession.ts"
import { queue, readAgent } from "./Agent.ts"

const issue = Effect.fnUntraced(function*(call: Call, change: DomainStatus, host: string) {
  const proof = opaqueToken()
  yield* call.tx.insert(flows).values({
    state: sha256Base64Url(proof),
    app: "domain:" + change.operation,
    callback: "https://" + host,
    seed: change.owner,
    challenge: String(change.revision),
    expires: Math.min(change.expires, call.now + 300000)
  })
  return { host, proof }
})

/** @internal */
export const domainLink = Effect.fnUntraced(function*(call: Call, operation: string) {
  const change = (yield* readAgent)?.domainChange
  if (
    !call.actor?.fresh || change?.stage !== "ready" || change.owner !== call.actor.id ||
    change.operation !== operation || call.now >= change.expires || call.now - change.checked > 300000
  ) return yield* new Conflict()

  const host = Array.head(hostsFor(change.address))
  if (Option.isNone(host)) return yield* new Unavailable()

  yield* audit(call, "domain.open", operation)
  return yield* issue(call, change, host.value)
})

/** @internal */
export const authorizeDomain = Effect.fnUntraced(function*(call: Call, input: DomainRequest) {
  const state = yield* readAgent
  const change = pendingDomain(state?.domainChange)
  if (!state || !call.actor?.fresh || input.step === "activate") return yield* new Conflict()

  if (input.step === "stage") {
    const [account] = yield* call.tx.select({ id: owner.id }).from(owner).where(isNotNull(owner.passwordHash))
    if (
      change || account?.id !== call.actor.id || input.current !== state.setup?.hosts[0] ||
      state.history.some((row) => row.id === input.operation)
    ) return yield* new Conflict()
  } else {
    if (
      !change || change.operation !== input.operation || change.owner !== call.actor.id ||
      change.revision !== input.revision
    ) return yield* new Conflict()

    if (input.step === "confirm") {
      const request = yield* HttpServerRequest.HttpServerRequest
      const token = request.cookies[appCookie("system")]
      if (
        change.stage !== "verify" || !token || request.headers.origin !== "https://console." + change.address.domain ||
        request.headers.host !== "api." + change.address.domain
      ) return yield* new Conflict()

      const [recent] = yield* call.tx.select({ id: families.id }).from(sessions)
        .innerJoin(families, eq(families.id, sessions.family)).where(and(
          eq(sessions.digest, sha256Base64Url(token)),
          gt(families.verified, change.switched)
        ))
      if (!recent) return yield* new Conflict()
    }
  }
  yield* audit(call, "domain." + input.step, input.operation)
})

/** @internal */
export const consumeDomainProof = Effect.fnUntraced(function*(call: Call, change: DomainStatus, proof: string) {
  if (change.stage !== "ready") return yield* new Conflict()
  if (change.expires <= call.now) return yield* new Unauthorized()

  const [used] = yield* call.tx.delete(flows).where(and(
    eq(flows.state, sha256Base64Url(proof)),
    eq(flows.app, "domain:" + change.operation),
    eq(flows.seed, change.owner),
    eq(flows.callback, call.origin),
    eq(flows.challenge, String(change.revision)),
    gt(flows.expires, call.now)
  )).returning({ state: flows.state })
  if (!used) return yield* new Unauthorized()
})

/** @internal */
export const domainAccess = Effect.fnUntraced(function*(payload: Record<string, unknown>) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const host = request.headers.host
  const change = (yield* readAgent)?.domainChange
  if (!change) return yield* new Missing()
  if (!host || request.headers.origin !== "https://" + host) return yield* new Unauthorized()
  if (typeof payload.proof !== "string" || payload.proof.length > 128) return yield* new Invalid({ field: "proof" })

  const proof = payload.proof
  const [home, , consoleHost] = hostsFor(change.address)
  if (consoleHost === undefined || (host !== home && host !== consoleHost)) return yield* new Forbidden()
  if (yield* retryAfter("password")) return HttpServerResponse.empty({ status: 429 })

  // Hash before the transaction so a slow KDF never holds a pooled connection.
  const password = host === home
    ? yield* provePassword({ mode: "login", username: payload.username, password: payload.password })
    : undefined

  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, request, [])
    yield* consumeDomainProof(call, change, proof)
    if (password) {
      const result = yield* applyPassword(call, password)
      if (result.login.id !== change.owner) return yield* new Forbidden()
      return HttpServerResponse.jsonUnsafe(yield* issue(call, change, consoleHost))
    }

    const verified = { ...call, actor: { id: change.owner, kind: "owner" as const, fresh: true } }
    yield* audit(verified, "domain.activate", change.operation)
    yield* queue(verified, {
      action: "domain",
      step: "activate",
      operation: change.operation,
      revision: change.revision
    })
    return HttpServerResponse.jsonUnsafe({ home })
  }))
})
