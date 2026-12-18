import { expect, type Page } from "@playwright/test"
import { Config, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { origins } from "./Origins.ts"

const fixtures = await Effect.runPromise(Config.Boolean("TEST_AI_FIXTURES").pipe(Config.withDefault(false)))

export async function intelligenceJourney(
  page: Page,
  guest: Page,
  headers: Record<string, string>,
  admin: Record<string, string>
) {
  const { request } = page
  const system = origins.api + "/system"
  const app = origins.api + "/alpha"
  const post = (path: string, data: unknown) => request.post(system + path, { headers: admin, data })

  expect((await guest.request.get(system + "/ai/usage")).status()).toBe(401)
  expect((await request.get(system + "/ai/providers")).status()).toBe(200)
  expect((await request.get(app + "/agents")).status()).toBe(200)
  const setup = await request.get(system + "/agents/setup")
  expect(await setup.json()).toContainEqual(expect.objectContaining({ id: "alpha", templates: [] }))
  expect((await guest.request.get(system + "/agents/setup")).status()).toBe(401)
  expect((await request.get(system + "/mcp/clients")).status()).toBe(200)

  if (!fixtures) return

  const created = await request.post(system + "/connections/workspace", { headers: admin })

  expect(created.status()).toBe(200)

  const { id: connection } = await created.json()
  const operation = "workspace.applications.current"

  expect((await post("/connections/" + connection + "/targets", { kind: "workspace" })).status()).toBe(200)

  const binding = await post("/bindings", {
    app: "alpha",
    environment: "development",
    slot: "system",
    target: "self",
    connection,
    kind: "workspace",
    operations: [operation]
  })

  expect(binding.status()).toBe(200)

  const slot = await binding.json()
  const result = await request.post(app + "/integrations/execute", {
    headers,
    data: {
      key: randomUUID(),
      operation,
      binding: slot.id,
      revision: slot.revision,
      input: {}
    }
  })

  expect(await result.json()).toMatchObject({ receipt: { state: "completed" }, data: { app: "alpha" } })

  const model = await post("/ai/profiles", {
    name: "local",
    model: "test",
    provider: "ollama",
    apps: ["alpha"],
    aliases: ["fast"],
    modes: ["text", "structured"],
    enabled: true,
    privacy: ["internal", "private"],
    context: 4096,
    maxTokens: 128,
    streaming: true,
    pricing: { revision: 1, input: 1000000, output: 1000000 }
  })

  expect(model.status()).toBe(200)
  expect((await post("/ai/budgets", { period: "day", limit: 4096 })).status()).toBe(200)

  const invoke = (route: string) =>
    request.post(app + "/ai/" + route, { headers, data: { profile: "fast", prompt: "Test", key: randomUUID() } })
  const requests = await Promise.all([invoke("generate"), invoke("generate")])

  expect(requests.map((item) => item.status()).sort()).toEqual([200, 402])
  expect(await (await request.get(system + "/ai/requests")).json()).toHaveLength(1)

  expect((await post("/ai/budgets", { period: "day", limit: 50000 })).status()).toBe(200)

  const stream = await invoke("stream")
  const body = await stream.text()

  expect(stream.status()).toBe(200)
  expect(body).toContain("Checked")
  expect(body).toContain("completed")

  const published = await post("/instructions", {
    kind: "prompt",
    scope: "application",
    apps: ["alpha"],
    enabled: true,
    name: "review",
    revision: 0,
    description: "Review a topic",
    content: "Review the supplied topic.",
    input: { type: "object", required: ["topic"], properties: { topic: { type: "string" } } },
    output: { type: "object", required: ["answer"], properties: { answer: { type: "string" } } }
  })

  expect(published.status()).toBe(200)

  const review = (topic: unknown) => request.post(app + "/ai/prompt", {
    headers,
    data: {
      context: { prompt: "review", skills: [] },
      parameters: { topic },
      input: { key: randomUUID(), profile: "fast", prompt: "Review." }
    }
  })

  expect((await review(1)).status()).toBe(400)
  expect((await review("A topic")).status()).toBe(200)

  const agent = await post("/agents", {
    app: "alpha",
    definition: {
      name: "briefing",
      instructions: "Summarize.",
      profile: "fast",
      privacy: "private",
      skills: [],
      grants: [],
      maxTurns: 2,
      maxTools: 0,
      maxCost: 10000,
      maxTokens: 128,
      timeout: 30000,
      retention: 60000
    }
  })

  expect(agent.status()).toBe(200)

  const definition = await agent.json()
  const submission = await request.post(app + "/agents/" + definition.id + "/run", {
    headers,
    data: { task: "Review.", key: randomUUID(), revision: definition.revision }
  })

  expect(submission.status()).toBe(200)

  const { id } = await submission.json()

  await expect.poll(async () => (await request.get(app + "/agents/runs/" + id)).json(), { timeout: 25000 })
    .toMatchObject({ answer: "Checked" })

  const filters = await post("/ai/profiles", {
    name: "filters",
    model: "test",
    provider: "ollama",
    apps: [],
    roles: [{ app: "system", role: "console-filter" }],
    aliases: [],
    modes: ["structured"],
    enabled: true,
    privacy: ["internal"],
    context: 4096,
    maxTokens: 600,
    streaming: false
  })

  expect(filters.status()).toBe(200)

  // The fixture returns an agent answer instead of filter rules.
  const suggestion = await post("/ai/filters", {
    key: randomUUID(),
    question: "failed runs",
    fields: ["status"],
    dates: []
  })

  expect(suggestion.status()).toBe(502)
  expect(await suggestion.json()).toEqual({ _tag: "Malformed" })
}
