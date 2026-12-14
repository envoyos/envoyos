/**
 * Reserve each permitted dispatch atomically and settle the original row on every exit.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import type { Principal } from "@envoyos/integrations/Authority"
import type * as AI from "@envoyos/protocol/AI"
import { and, eq, gte, sql } from "drizzle-orm"
import { Clock, Config, Effect } from "effect"

import { type Attribution, check, lock } from "../Budgets.ts"
import { type AIError, reject } from "../Errors.ts"
import type { Profile } from "../Models.ts"
import { profiles, requests } from "../Schema.ts"
import { charge, type Counts, estimate } from "./Price.ts"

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
    input: typeof AI.request.Type,
    profile: Profile,
    attempt: number,
    source: Attribution
  ) {
    const paused = yield* Config.Boolean("AI_PAUSED").pipe(Config.withDefault(false))

    if (paused) return yield* reject("Denied")

    const db = yield* Database
    const owner = principal.owner
    const key = sha256Base64Url(input.key)
    const price = yield* estimate(profile, input)

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const environment = yield* lock(tx, principal)
      const started = yield* Clock.currentTimeMillis
      const [current] = yield* tx.select({ id: profiles.id }).from(profiles).where(and(
        eq(profiles.owner, owner),
        eq(profiles.environment, environment),
        eq(profiles.name, profile.name),
        eq(profiles.revision, profile.revision),
        eq(profiles.current, true)
      )).for("share")

      if (!current) return yield* reject("Conflict")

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

      if (active.count >= (profile.concurrency ?? 4)) return yield* reject("Limited")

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
        mode: input.mode ?? "text",
        state: "running",
        pricing: profile.pricing?.revision,
        started,
        ...price
      }

      yield* check(tx, values)

      const [row] = yield* tx.insert(requests).values(values).returning()

      return row
    }))
  }
)

/**
 * A provider timeout or interrupted request retains its full reservation until owner review.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("AI.settle")(
  function*(id: string, profile: Profile, first: number | null, counts?: Counts, error?: AIError["reason"]) {
    const db = yield* Database
    const finished = yield* Clock.currentTimeMillis
    const cost = counts && profile.pricing ? yield* charge(profile.pricing, counts) : null
    const state = error === "Interrupted" ? "cancelled" : error ? "failed" : cost === null ? "unresolved" : "completed"

    const [row] = yield* db.update(requests).set({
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
      .where(and(eq(requests.id, id), eq(requests.state, "running"))).returning({ cost: requests.cost })

    if (!row) return yield* reject("Conflict")

    return row.cost
  }
)
