/**
 * Reserve each permitted dispatch atomically and settle the original row on every exit.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { authority, type Principal } from "@envoyos/integrations/Authority"
import { capacity } from "@envoyos/limits/Policy"
import { and, eq, gte, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { AIConfig } from "../AIConfig.ts"
import { type Attribution, check, lock } from "../Budgets.ts"
import { AIError, reject } from "../Errors.ts"
import { installed, workload } from "../Grants.ts"
import { type GatewayRequest, type Profile, resolve } from "../Models.ts"
import { requests } from "../Schema.ts"
import { charge, type Counts, estimate } from "./Price.ts"
import { record } from "./Usage.ts"

/**
 * Reserve before touching the provider. A key can start only one chain of attempts.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reserve = Effect.fn("AI.reserve")(
  function*(
    principal: Principal,
    app: string,
    input: GatewayRequest,
    profile: Profile,
    attempt: number,
    source: Attribution,
    streaming = false,
    sdk?: { readonly tools: boolean; readonly structured: boolean; readonly vision: boolean }
  ) {
    const { paused } = yield* AIConfig

    if (paused) return yield* reject("Denied")

    const db = yield* Database
    const owner = principal.owner
    const key = sha256Base64Url(input.key)

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const environment = yield* lock(tx, principal)
      const lockKey = JSON.stringify(["ai-profiles", owner, environment])

      // A fallback can remain current after its primary grant has been revoked.
      yield* tx.execute(sql`select pg_advisory_xact_lock_shared(hashtextextended(${lockKey},0))`)

      const candidates = yield* resolve(principal, app, input, streaming, source.pinnedProfile, source.requireRole)
      const current = candidates.find((item) => item.name === profile.name && item.revision === profile.revision)

      if (!current) return yield* reject("Conflict")

      const mode = sdk?.vision ? "vision" : sdk?.structured ? "structured" : input.mode ?? "text"

      if (installed(app)) {
        const role = yield* workload(tx, app, input.profile)

        if (
          !role.modes.some((value) => value === mode) || streaming && !role.streaming ||
          (sdk?.tools || input.tools?.length) && !role.tools
        ) return yield* reject("Denied")
      }

      const started = yield* Clock.currentTimeMillis
      const price = yield* estimate(current, input, sdk?.tools)

      const [existing] = yield* tx.select({ id: requests.id }).from(requests).where(and(
        eq(requests.owner, owner),
        eq(requests.environment, environment),
        eq(requests.app, app),
        eq(requests.key, key),
        eq(requests.attempt, attempt)
      ))

      if (existing) return yield* reject("Conflict")

      const [active] = yield* tx.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(requests).where(and(
        eq(requests.owner, owner),
        eq(requests.environment, environment),
        eq(requests.profile, profile.name),
        eq(requests.state, "running"),
        gte(requests.started, started - 660000)
      ))

      if (
        capacity({ scope: profile.name, unit: "concurrency", limit: profile.concurrency ?? 4, held: active.count }, 1)
          .blocked
      ) return yield* reject("Limited")

      const values = {
        owner,
        environment,
        app,
        key,
        attempt,
        trace: principal.trace,
        agent: source.agent,
        workflow: source.workflow,
        run: source.run,
        profile: profile.name,
        role: input.profile,
        revision: profile.revision,
        provider: profile.provider,
        model: profile.model,
        mode,
        state: "running" as const,
        pricing: profile.pricing?.revision,
        started,
        ...price
      }

      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const decision = yield* Effect.result(check(tx, values, source.evaluation && current.provider !== "ollama"))

      if (decision._tag === "Failure") {
        if (decision.failure._tag !== "AIError") return yield* decision.failure

        yield* asPrincipal(audit("ai.blocked", decision.failure.constraint?.id ?? app, "deny"))
        return decision.failure
      }

      const [row] = yield* tx.insert(requests).values(values).returning()

      yield* record(tx, undefined, row)
      yield* asPrincipal(audit("ai.reserve", row.id))

      return row
    })).pipe(Effect.flatMap((result) => result instanceof AIError ? Effect.fail(result) : Effect.succeed(result)))
  }
)

/**
 * Failures that prove the provider did no billable work: an explicit rejection, or an outage before it accepted the
 * request. Every other failure may have been charged.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const uncharged = (reason: AIError["reason"]) =>
  reason === "Limited" || reason === "Denied" || reason === "Invalid" || reason === "Unavailable"

/**
 * A failed or interrupted request is priced at the usage the provider reported, so it releases its reservation.
 * Without reported usage it retains the full reservation until owner review.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("AI.settle")(
  function*(id: string, profile: Profile, first: number | null, counts?: Counts, error?: AIError["reason"]) {
    const db = yield* Database
    const finished = yield* Clock.currentTimeMillis
    const cost = error && uncharged(error)
      ? 0
      : counts && profile.pricing
      ? yield* charge(profile.pricing, counts)
      : null
    const state = error === "Interrupted" ? "cancelled" : error ? "failed" : cost === null ? "unresolved" : "completed"

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.update(requests).set({
        state,
        finished,
        first,
        cost,
        reason: error ?? null,
        ...counts &&
          {
            input: counts.input,
            output: counts.output,
            cached: counts.cached,
            reasoning: counts.reasoning,
            tools: counts.tools
          }
      })
        .where(and(eq(requests.id, id), eq(requests.state, "running"))).returning()

      if (!row) return yield* reject("Conflict")

      // A running request has no cost or counts yet: only settlement writes them.
      yield* record(tx, { ...row, cost: null, input: null, output: null }, row)
      yield* authority(tx, {
        owner: row.owner,
        apps: [row.app],
        fresh: false,
        trace: row.trace
      }, yield* Clock.currentTimeMillis)(audit("ai.settle", id, state))

      return row.cost
    }))
  }
)
