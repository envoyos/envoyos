/**
 * Model generation and agent runs an app asks for with its owner's token, within the owner's model settings.
 */
import { assert, describe, layer } from "@effect/vitest"
import { save } from "@envoyos/agents/Definitions"
import { worker } from "@envoyos/agents/Runner"
import * as Budgets from "@envoyos/ai/Budgets"
import { assign, configure, list } from "@envoyos/ai/Models"
import { Reply } from "@envoyos/api/Installed"
import { Effect, Layer, Schema } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { randomUUID } from "node:crypto"

import { agentPass } from "../fixtures/AgentStages.ts"
import { journalSession, seedDataApp } from "../fixtures/InstalledSession.ts"
import { inRuntime, Postgres } from "../setup/Postgres.ts"

// A local model that serves Journal's summary role.
const modelFor = (app: string) =>
  ({
    name: "local",
    model: "test",
    provider: "ollama",
    enabled: true,
    apps: [],
    aliases: [],
    roles: [{ app, role: "summary" }],
    modes: ["text", "structured"],
    privacy: ["private"],
    context: 4096,
    maxTokens: 100,
    streaming: true,
    pricing: { revision: 1, input: 1000000, output: 1000000 }
  }) as const

const configured = Effect.gen(function*() {
  const context = yield* journalSession
  const config = modelFor(context.journal.installation.id)
  yield* configure(context.principal, config).pipe(Effect.provide(context.services))

  return { ...context, config, discover: { ...context.query, _tag: "Discover" } }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed models", (it) => {
  it.effect("reports generation as not configured until the owner adds a model for the role", () =>
    inRuntime(Effect.gen(function*() {
      const { post, query, generate, principal, services, journal } = yield* journalSession
      const discover = { ...query, _tag: "Discover" }

      assert.containsSubset(yield* post(generate), { value: { failure: "NotConfigured" } })
      assert.containsSubset(yield* post(discover), { availability: { _tag: "NotConfigured" } })

      yield* configure(principal, modelFor(journal.installation.id)).pipe(Effect.provide(services))

      assert.containsSubset(yield* post(discover), { availability: { _tag: "Available" } })
    })))

  it.effect("reports an exhausted budget and leaves the refused call uncharged", () =>
    inRuntime(Effect.gen(function*() {
      const { post, generate, discover, principal, journal } = yield* configured

      yield* Budgets.configure(principal, { period: "day", app: journal.installation.id, limit: 100000, requests: 0 })

      assert.containsSubset(yield* post(discover), { availability: { _tag: "QuotaExceeded" } })
      assert.containsSubset(yield* post(generate), { value: { failure: "Budget", charge: "uncharged" } })
    })))

  it.effect("denies generation for a role the app does not declare", () =>
    inRuntime(Effect.gen(function*() {
      const { post, generate } = yield* configured

      assert.containsSubset(yield* post({ ...generate, resource: "other" }), { value: { failure: "Denied" } })
    })))

  it.effect("charges a generation once per key", () =>
    inRuntime(Effect.gen(function*() {
      const { post, generate, calls } = yield* configured

      assert.containsSubset(yield* post(generate), {
        value: { text: "Done", cost: 8, model: "test", charge: "settled" }
      })
      assert.containsSubset(yield* post(generate), { value: { failure: "Conflict" } })
      assert.deepStrictEqual(calls, ["test"])
    })))

  it.effect("streams a generation and settles its charge in the last frame", () =>
    inRuntime(Effect.gen(function*() {
      const { send, query, prompt } = yield* configured

      const stream = yield* send({ ...query, payload: { action: "stream", prompt: { ...prompt, key: randomUUID() } } })

      assert.strictEqual(stream.headers.get("content-type"), "application/x-ndjson")
      const frames = (yield* Effect.promise(() => stream.text())).trim().split("\n").map((line) =>
        Schema.decodeUnknownSync(Schema.fromJsonString(Reply))(line)
      )
      assert.containsSubset(frames.at(-1), {
        value: { type: "completed", result: { cost: 11, model: "test", charge: "settled" } }
      })
    })))

  it.effect("stops generation once the owner unassigns the role", () =>
    inRuntime(Effect.gen(function*() {
      const { post, generate, principal, services, config } = yield* configured

      yield* configure(principal, { ...config, roles: [], revision: 1 }).pipe(Effect.provide(services))

      assert.containsSubset(yield* post(generate), { value: { failure: "NotConfigured" } })
    })))

  it.effect("serves every app from the default model, also one installed later, until the owner turns a role off", () =>
    inRuntime(Effect.gen(function*() {
      const { post, generate, query, principal, services, journal, actor } = yield* journalSession
      const discover = { ...query, _tag: "Discover" }
      const role = { app: journal.installation.id, role: "summary" }

      yield* Effect.gen(function*() {
        yield* configure(principal, { ...modelFor(role.app), roles: [], default: "smart" })
        assert.containsSubset(yield* post(generate), { value: { text: "Done" } })

        const later = yield* seedDataApp("tasks", { id: actor.id, actor })
        const [served] = yield* list(principal)
        assert.includeDeepMembers(served.roles.map(({ app, role }) => ({ app, role })), [
          role,
          { app: later.installation.id, role: "summary" }
        ])

        yield* assign(principal, { ...role, previous: "local", profile: null })
        assert.containsSubset(yield* post(discover), { availability: { _tag: "NotConfigured" } })

        // A later save of the profile must not bring the declined role back.
        const [saved] = yield* list(principal)
        yield* configure(principal, saved)
        const [kept] = yield* list(principal)
        assert.notDeepInclude(kept.roles.map(({ app, role }) => ({ app, role })), role)
        assert.include(kept.roles.map(({ app }) => app), later.installation.id)
      }).pipe(Effect.provide(services))
    })))

  describe("agents", () => {
    const defined = Effect.gen(function*() {
      const context = yield* configured
      const { principal, services, config, journal, query } = context
      yield* configure(principal, { ...config, model: "test-agent", revision: 1 }).pipe(Effect.provide(services))
      const agent = yield* save(principal, {
        app: journal.installation.id,
        definition: {
          name: "assistant",
          profile: "summary",
          instructions: "Private instructions",
          privacy: "private",
          skills: [],
          grants: [],
          maxTurns: 2,
          maxTools: 0,
          maxCost: 50000,
          maxTokens: 100,
          timeout: 120000,
          retention: 60000
        }
      })

      return { ...context, agent, command: { ...query, operation: "agents.run" } }
    })

    it.effect("list a definition's limits without its instructions", () =>
      inRuntime(Effect.gen(function*() {
        const { post, command } = yield* defined

        const preflight = yield* post({ ...command, resource: "definitions", payload: { action: "list" } })

        assert.notInclude(JSON.stringify(preflight), "Private instructions")
        assert.containsSubset(preflight, { value: [{ maxCost: 50000, paused: false, revision: 1 }] })
      })))

    it.effect("run a submitted task and report its answer and cost", () =>
      inRuntime(Effect.gen(function*() {
        const { post, command, agent, services } = yield* defined
        const submitted = yield* post({
          ...command,
          resource: agent.id,
          payload: { action: "submit", input: { key: randomUUID(), revision: 1, task: "Get started" } }
        })
        const { value: { id } } = yield* Schema.decodeUnknownEffect(
          Schema.Struct({ value: Schema.Struct({ id: Schema.String }) })
        )(submitted)

        yield* TestClock.withLive(agentPass([])).pipe(
          Effect.provide(worker([]).pipe(Layer.provideMerge(WorkflowEngine.layerMemory), Layer.provideMerge(services)))
        )

        assert.containsSubset(yield* post({ ...command, resource: id, payload: { action: "inspect" } }), {
          value: { answer: "Ready", cost: 8 }
        })
      })))
  })
})
