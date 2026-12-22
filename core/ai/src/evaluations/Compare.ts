/**
 * Bounded evaluation runs retain scores and usage without retaining test content.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { deployment, fresh, type Principal } from "@envoyos/integrations/Authority"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import type * as Generation from "@envoyos/protocol/ai/Generation"
import type * as Profiles from "@envoyos/protocol/ai/Profiles"
import type { EvaluationEntry, EvaluationRequest } from "@envoyos/protocol/Knowledge"
import { and, desc, eq } from "drizzle-orm"
import { Clock, Effect } from "effect"
import type { HttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import type { AIConfig } from "../AIConfig.ts"
import { evaluations } from "../context/Schema.ts"
import { type AIError, reject } from "../Errors.ts"
import { embed, generate } from "../Gateway.ts"

interface Answer {
  readonly id: string
  readonly profile: string
  readonly revision: number
  readonly cost: number | null
  readonly text: string
  readonly object: unknown
  readonly tools: ReadonlyArray<string>
  readonly dimension: typeof Profiles.EmbeddingDimension.Type | undefined
}

// An embedding returns vectors, not text, so its case records the vector size the model returned instead of output.
const answer = (
  actor: Principal,
  app: string,
  profile: string,
  request: typeof Generation.GenerationRequest.Type,
  maxCost: number,
  pinnedProfile: string | undefined
): Effect.Effect<Answer, AIError, Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig> => {
  const source = { evaluation: true, ...(pinnedProfile && { pinnedProfile, requireRole: true }) }

  if (request.mode === "embedding") {
    return embed(actor, app, {
      key: randomUUID(),
      profile,
      inputs: [request.prompt],
      maxCost,
      ...(request.revision !== undefined && { revision: request.revision }),
      ...(request.privacy !== undefined && { privacy: request.privacy })
    }, source).pipe(Effect.map((result) => ({
      id: result.id,
      profile: result.profile,
      revision: result.revision,
      cost: result.cost,
      text: "",
      object: undefined,
      tools: [],
      dimension: result.dimension
    })))
  }

  return generate(actor, app, { ...request, profile, key: randomUUID(), maxCost }, source).pipe(
    Effect.map((result) => ({
      id: result.id,
      profile: result.profile,
      revision: result.revision,
      cost: result.cost,
      text: result.text,
      object: result.object,
      tools: result.tools.map((tool) => tool.name),
      dimension: undefined
    }))
  )
}

const score = (text: string, expected: ReadonlyArray<string>) =>
  expected.length ?
    expected.filter((phrase) => text.includes(phrase)).length / expected.length :
    null

/**
 * Compares exact output markers and citation IDs. Every invocation reserves its own ceiling.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.fn("Evaluations.run")(function*(actor: Principal, input: typeof EvaluationRequest.Type) {
  yield* fresh(actor)
  if (!input.consent) return yield* reject("Denied")

  const db = yield* Database
  const environment = yield* deployment
  const { app, profiles, cases, maxCost } = input

  if (!actor.apps.includes(app) || new Set(profiles).size !== profiles.length) return yield* reject("Invalid")

  const report: Array<typeof EvaluationEntry.Type> = []

  for (const profile of profiles) {
    for (const example of cases) {
      const started = yield* Clock.currentTimeMillis
      const request = example.input
      const outcome = yield* Effect.result(answer(actor, app, profile, request, maxCost, input.pinnedProfile))
      const duration = (yield* Clock.currentTimeMillis) - started
      const row = { profile, name: example.name, duration }

      if (outcome._tag === "Failure") {
        report.push({
          ...row,
          success: false,
          reason: outcome.failure._tag === "AIError" ? outcome.failure.reason : "Unavailable"
        })
        continue
      }

      const result = outcome.success
      const text = result.object === undefined ? result.text : JSON.stringify(result.object)

      report.push({
        ...row,
        success: true,
        request: result.id,
        model: result.profile,
        revision: result.revision,
        schemaValid: request.schema ? result.object !== undefined : null,
        accuracy: score(text, example.expected),
        citations: score(text, example.citations),
        cost: result.cost,
        tools: result.tools,
        ...(result.dimension !== undefined && { dimension: result.dimension })
      })
    }
  }

  const [saved] = yield* db.insert(evaluations).values({
    owner: actor.owner,
    environment,
    app,
    created: yield* Clock.currentTimeMillis,
    report
  }).returning({ id: evaluations.id, created: evaluations.created, app: evaluations.app, report: evaluations.report })

  return saved
})

/**
 * Returns the most recent comparisons in this deployment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Evaluations.history")(function*(actor: Principal) {
  const db = yield* Database
  const environment = yield* deployment

  return yield* db.select({
    id: evaluations.id,
    created: evaluations.created,
    app: evaluations.app,
    report: evaluations.report
  }).from(evaluations).where(and(
    eq(evaluations.owner, actor.owner),
    eq(evaluations.environment, environment)
  )).orderBy(desc(evaluations.created)).limit(50)
})
