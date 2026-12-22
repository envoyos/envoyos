/**
 * The `intelligence` group: provider keys, models, profiles, role assignments, budgets, spend, AI requests,
 * evaluations, the instruction library and memories. Reads answer from the world through `intelligenceFixtures`, so
 * the encode test checks what is served; writes run the same actions the panel dispatches and fail with the errors
 * the endpoint declares.
 * @stability unstable
 * @since 0.0.1
 */
import type { intelligence } from "@envoyos/api/Intelligence"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import type { EvaluationEntry } from "@envoyos/protocol/Knowledge"
import { Missing } from "@envoyos/sdk/Errors"
import { Provider } from "@envoyos/sdk/Intelligence"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import {
  assignRole,
  changeMemory,
  changeProvider,
  connectProvider,
  nextId,
  publishInstruction,
  rememberMemory,
  saveProfile,
  testProvider
} from "../actions/intelligence.ts"
import { recordEvaluation, removeBudget, setBudget, settleRequest } from "../actions/spend.ts"
import { budgetKey, budgetStatus } from "../world/spend.ts"
import type { World } from "../world/World.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const within = (at: number, from: number | undefined, to: number | undefined) =>
  (from === undefined || at >= from) && (to === undefined || at < to)

const percentile = (values: ReadonlyArray<number>, rank: number) => {
  if (values.length === 0) return null

  const sorted = [...values].sort((a, b) => a - b)

  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * rank) - 1)]
}

const usageSummary = (current: World, from?: number, to?: number) => {
  const requests = current.intelligence.requests.filter((item) => within(item.started, from, to))
  const finished = requests.filter((item) => item.finished !== null)

  return {
    requests: requests.length,
    failureRate: finished.length ? finished.filter((item) => item.state === "failed").length / finished.length : null,
    p95: percentile(finished.flatMap((item) => item.finished === null ? [] : [item.finished - item.started]), 0.95),
    unresolved: requests.filter((item) => item.cost === null).length
  }
}

const instructionsOf = (current: World, kind: "skill" | "prompt") =>
  current.intelligence.instructions.filter((item) => item.kind === kind)

/**
 * What each simulated read of `intelligence` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const intelligenceFixtures = {
  intelligence: {
    // Domain C: observability, intelligence and connections
    localModels: (world) => world.intelligence.localModels,
    catalog: (world) => world.intelligence.catalog,
    providers: () => Provider.literals,
    connections: (world) => world.intelligence.connections,
    profiles: (world) => world.intelligence.profiles,
    // The models each connected provider offers, from the catalog, plus the local server's.
    models: (world) => [
      ...world.intelligence.catalog.filter((entry) =>
        world.intelligence.connections.some((item) => item.enabled && item.provider === entry.provider)
      ).map((entry) => ({
        provider: entry.provider,
        model: entry.model,
        modes: entry.vision ? ["text" as const, "structured" as const, "vision" as const] : ["text" as const],
        context: entry.context ?? 200000
      })),
      ...world.intelligence.localModels.map((model) => ({
        provider: "ollama" as const,
        model,
        modes: ["embedding" as const],
        context: 8192
      }))
    ],
    budgets: (world) => world.intelligence.budgets.map((policy) => budgetStatus(world.intelligence, policy, world.now)),
    roles: (world) => world.intelligence.roles,
    costs: (world) => world.intelligence.costs,
    usageSummary: (world) => usageSummary(world),
    requests: (world) => world.intelligence.requests,
    history: (world) => world.intelligence.evaluations,
    skills: (world) => instructionsOf(world, "skill"),
    prompts: (world) => instructionsOf(world, "prompt"),
    memories: (world) => world.intelligence.memories
  }
} satisfies Testing.Fixtures<typeof intelligence, World>

const read = intelligenceFixtures.intelligence

// Suggest filters from the fields the question names: "status failed" filters `status` to `failed`.
const suggestFilters = (question: string, fields: ReadonlyArray<string>) => {
  const words = question.toLowerCase().split(/\s+/).filter(Boolean)
  const rules = fields.flatMap((field) => {
    const at = words.indexOf(field.toLowerCase())
    const value = at >= 0 ? words[at + 1] : undefined

    return value ? [{ field, exclude: words[at - 1] === "not", values: [value] }] : []
  })

  return { any: false, rules: rules.slice(0, 12) }
}

/**
 * The `intelligence` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const intelligenceGroup = HttpApiBuilder.group(EnvoyosApi, "intelligence", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    designWidget: ({ payload }) =>
      Effect.succeed({
        title: payload.question.slice(0, 64).trim() || "Widget",
        blocks: [
          { kind: "text" as const, label: payload.question.slice(0, 96), value: 0 },
          { kind: "progress" as const, label: "Progress", value: 60 },
          { kind: "runs" as const, label: "Recent runs", value: 0 }
        ]
      }),
    filters: ({ payload }) => Effect.succeed(suggestFilters(payload.question, payload.fields)),
    localModels: () => Effect.map(world, read.localModels),
    catalog: () => Effect.map(world, read.catalog),
    providers: () => Effect.succeed(read.providers()),
    connections: () => Effect.map(world, read.connections),
    addConnection: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const id = nextId("provider", current.intelligence.connections.map((item) => item.id))
      yield* Store.act(connectProvider, id, payload.provider, payload.name)

      return { id }
    }),
    updateConnection: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(changeProvider, params.id, "key" in payload ? { rotate: true } : { enabled: payload.enabled })

      return { id: params.id }
    }),
    testConnection: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(testProvider, params.id)

      return payload.provider === "ollama"
        ? next.intelligence.localModels
        : next.intelligence.catalog.filter((entry) => entry.provider === payload.provider).map((entry) => entry.model)
    }),
    connect: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const id = nextId("provider", current.intelligence.connections.map((item) => item.id))
      yield* Store.act(connectProvider, id, payload.provider, null)

      return { id }
    }),
    install: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const id = nextId("provider", current.intelligence.connections.map((item) => item.id))
      yield* Store.act(connectProvider, id, payload.secret.provider, null)
      let next = current
      for (const profile of payload.profiles) {
        next = yield* Store.act(saveProfile, { ...profile, connection: id })
      }

      return next.intelligence.profiles.filter((item) => payload.profiles.some((saved) => saved.name === item.name))
    }),
    profiles: () => Effect.map(world, read.profiles),
    models: () => Effect.map(world, read.models),
    configure: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(saveProfile, payload)

      return yield* written(next.intelligence.profiles.find((item) => item.name === payload.name))
    }),
    budgets: () => Effect.map(world, read.budgets),
    roles: () => Effect.map(world, read.roles),
    assignRole: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(assignRole, payload)

      return payload
    }),
    removeBudget: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(removeBudget, params.id)

      return { id: params.id }
    }),
    budget: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const key = budgetKey(payload)
      const id = current.intelligence.budgets.find((item) => item.key === key)?.id ??
        nextId("budget", current.intelligence.budgets.map((item) => item.id))
      const next = yield* Store.act(setBudget, id, payload)

      const budget = yield* written(next.intelligence.budgets.find((item) => item.key === key))

      return budgetStatus(next.intelligence, budget, next.now)
    }),
    settle: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(settleRequest, payload.id, payload.cost)

      return yield* written(next.intelligence.requests.find((item) => item.id === payload.id))
    }),
    costs: ({ query }) =>
      Effect.map(world, (current) => read.costs(current).filter((row) => within(row.day, query.from, query.to))),
    usageSummary: ({ query }) => Effect.map(world, (current) => usageSummary(current, query.from, query.to)),
    requests: () => Effect.map(world, read.requests),
    request: Effect.fnUntraced(function*({ params }) {
      const request = (yield* world).intelligence.requests.find((item) => item.id === params.id)
      if (!request) return yield* new Missing({})

      return request
    }),
    history: () => Effect.map(world, read.history),
    evaluate: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const taken = current.intelligence.evaluations.map((item) => item.id)
      const report = payload.profiles.flatMap((name, index) =>
        payload.cases.map((test, run): typeof EvaluationEntry.Type => {
          // Each entry names a role of the app, which resolves to the profile granted it. A pinned profile must be that
          // one, so the test reaches the model the owner saw.
          const profile = current.intelligence.profiles.find((item) =>
            (item.name === name || item.roles?.some((grant) => grant.app === payload.app && grant.role === name)) &&
            (payload.pinnedProfile === undefined || item.name === payload.pinnedProfile)
          )
          if (!profile?.enabled) {
            return { profile: name, name: test.name, duration: 0, success: false, reason: "Profile unavailable" }
          }

          return {
            profile: name,
            name: test.name,
            duration: 640 + run * 120,
            success: true,
            request: nextId("aiRequest", taken, 9200 + index * 20 + run),
            model: profile.model,
            revision: profile.revision ?? 1,
            schemaValid: true,
            accuracy: test.expected.length ? 0.9 : null,
            citations: test.citations.length ? 1 : null,
            cost: Math.round((profile.pricing?.input ?? 0) / 1000),
            tools: [],
            ...test.input.mode === "embedding" && profile.dimension !== undefined && { dimension: profile.dimension }
          }
        })
      )
      const evaluation = { id: nextId("aiRequest", taken, 9000), created: current.now, app: payload.app, report }
      yield* Store.act(recordEvaluation, evaluation)

      return evaluation
    }),
    index: Effect.fnUntraced(function*({ payload }) {
      const profile = (yield* world).intelligence.profiles.find((item) => item.name === payload.profile)
      if (!profile) return yield* new Missing({})

      return { model: profile.model, indexed: 128, complete: true }
    }),
    skills: () => Effect.map(world, read.skills),
    prompts: () => Effect.map(world, read.prompts),
    publish: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(publishInstruction, payload)

      return yield* written(
        next.intelligence.instructions.find((item) => item.kind === payload.kind && item.name === payload.name)
      )
    }),
    memories: () => Effect.map(world, read.memories),
    remember: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const id = payload.id ?? nextId("aiRequest", current.intelligence.memories.map((item) => item.id), 9100)
      const next = yield* Store.act(rememberMemory, id, payload)
      const saved = yield* written(next.intelligence.memories.find((item) => item.id === id))

      return { id, revision: saved.revision, confirmed: saved.confirmed }
    }),
    change: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(changeMemory, params.id, payload.revision, payload.action)

      return { id: params.id, action: payload.action }
    })
  }))
