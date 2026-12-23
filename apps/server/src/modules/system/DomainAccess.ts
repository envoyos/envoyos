/**
 * Bind short-lived move proofs to one reviewed operation, owner, hostname and step.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { applyPassword, provePassword } from "@envoyos/identity/passkeys/Password"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, flows, sessions } from "@envoyos/identity/Schema"
import { appCookie } from "@envoyos/identity/Sessions"
import { type DomainRequest, type DomainStatus, hostsFor, pendingDomain } from "@envoyos/protocol/Domains"
import { Conflict, Forbidden, Invalid, Missing, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { and, eq, gt, isNotNull } from "drizzle-orm"
import { Array, Effect, Option } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"

import { context } from "../../platform/http/Request.ts"
import { rateLimited, retryAfter } from "../../platform/ratelimit/Sensitive.ts"
import { queue, readAgent } from "./Agent.ts"

const issue = Effect.fnUntraced(function*(change: DomainStatus, host: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const proof = opaqueToken()
  yield* tx.insert(flows).values({
    state: sha256Base64Url(proof),
    app: "domain:" + change.operation,
    callback: "https://" + host,
    seed: change.owner,
    challenge: String(change.revision),
    expires: Math.min(change.expires, now + 300000)
  })
  return { host, proof }
})

/**
 * Issues a sign-in link on the new domain for a ready domain move the fresh owner reviewed.
 * @internal
 */
export const domainLink = Effect.fnUntraced(function*(operation: string) {
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  const change = (yield* readAgent)?.domainChange
  if (
    !actor?.fresh || change?.stage !== "ready" || change.owner !== actor.id ||
    change.operation !== operation || now >= change.expires || now - change.checked > 300000
  ) return yield* new Conflict()

  const host = Array.head(hostsFor(change.address))
  if (Option.isNone(host)) return yield* new Unavailable()

  yield* audit("domain.open", operation)
  return yield* issue(change, host.value)
})

/**
 * Checks that the fresh owner may run a step of a domain move, and audits it.
 * @internal
 */
export const authorizeDomain = Effect.fnUntraced(function*(input: DomainRequest) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  const state = yield* readAgent
  const change = pendingDomain(state?.domainChange)
  if (!state || !actor?.fresh || input.step === "activate") return yield* new Conflict()

  if (input.step === "stage") {
    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNotNull(owner.passwordHash))
    if (
      change || account?.id !== actor.id || input.current !== state.setup?.hosts[0] ||
      state.history.some((row) => row.id === input.operation)
    ) return yield* new Conflict()
  } else {
    if (
      !change || change.operation !== input.operation || change.owner !== actor.id ||
      change.revision !== input.revision
    ) return yield* new Conflict()

    if (input.step === "confirm") {
      const request = yield* HttpServerRequest.HttpServerRequest
      const token = request.cookies[appCookie("system")]
      if (
        change.stage !== "verify" || !token || request.headers.origin !== "https://console." + change.address.domain ||
        request.headers.host !== "api." + change.address.domain
      ) return yield* new Conflict()

      const [recent] = yield* tx.select({ id: families.id }).from(sessions)
        .innerJoin(families, eq(families.id, sessions.family)).where(and(
          eq(sessions.digest, sha256Base64Url(token)),
          gt(families.verified, change.switched)
        ))
      if (!recent) return yield* new Conflict()
    }
  }
  yield* audit("domain." + input.step, input.operation)
})

/**
 * Consumes the single-use proof of a ready domain move for this owner and origin.
 * @internal
 */
export const consumeDomainProof = Effect.fnUntraced(function*(change: DomainStatus, proof: string) {
  const tx = yield* CurrentTransaction
  const { now, origin } = yield* RequestContext

  if (change.stage !== "ready") return yield* new Conflict()
  if (change.expires <= now) return yield* new Unauthorized()

  const [used] = yield* tx.delete(flows).where(and(
    eq(flows.state, sha256Base64Url(proof)),
    eq(flows.app, "domain:" + change.operation),
    eq(flows.seed, change.owner),
    eq(flows.callback, origin),
    eq(flows.challenge, String(change.revision)),
    gt(flows.expires, now)
  )).returning({ state: flows.state })
  if (!used) return yield* new Unauthorized()
})

/**
 * Signs the owner in on the new domain with a move proof and, on the console host, queues the activation step.
 * @internal
 */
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
  const retry = yield* retryAfter("password")
  if (retry) return yield* rateLimited(retry)

  // Hash before the transaction so a slow KDF never holds a pooled connection.
  const password = host === home
    ? yield* provePassword({ mode: "login", username: payload.username, password: payload.password })
    : undefined

  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const inRequest = yield* context(tx, request, [])
    yield* inRequest(consumeDomainProof(change, proof))
    if (password) {
      const result = yield* inRequest(applyPassword(password))
      if (result.login.id !== change.owner) return yield* new Forbidden()
      return HttpServerResponse.jsonUnsafe(yield* inRequest(issue(change, consoleHost)))
    }

    const verified = <A, E, R>(self: Effect.Effect<A, E, R>) =>
      inRequest(
        self.pipe(Effect.provideService(CurrentActor, { id: change.owner, kind: "owner" as const, fresh: true }))
      )
    yield* verified(audit("domain.activate", change.operation))
    yield* verified(queue({
      action: "domain",
      step: "activate",
      operation: change.operation,
      revision: change.revision
    }))
    return HttpServerResponse.jsonUnsafe({ home })
  }))
})
