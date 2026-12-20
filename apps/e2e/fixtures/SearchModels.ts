import { type APIRequestContext, expect } from "@playwright/test"

import { origins } from "./Origins.ts"

interface Model {
  readonly key: string
  readonly state: string
  readonly documents: number
  readonly covered: number
  readonly pending: number
  readonly failed: number
}

// Binds a local 384-dimension profile to "Search embeddings", builds it on the fixture receiver and switches search
// to it. The receiver gives "car", "automobile" and "vehicle" the same vector bucket.
export async function searchModelJourney(request: APIRequestContext, admin: Record<string, string>) {
  const system = origins.api + "/system"
  const profile = await request.post(system + "/ai/profiles", {
    headers: admin,
    data: {
      name: "search-local",
      provider: "ollama",
      model: "test",
      apps: [],
      aliases: [],
      roles: [{ app: "system", role: "search-embedding" }],
      enabled: true,
      modes: ["embedding"],
      privacy: ["internal", "confidential", "private"],
      context: 4096,
      maxTokens: 100,
      streaming: false,
      tools: false,
      dimension: 384
    }
  })

  expect(profile.status()).toBe(200)

  const models = async () => (await (await request.get(system + "/search/models")).json()) as ReadonlyArray<Model>
  const added = await request.post(system + "/search/models", { headers: admin, data: { privacy: "confidential" } })

  expect(added.status()).toBe(200)
  expect(await added.json()).toContainEqual(expect.objectContaining({
    key: "ollama/test/384",
    state: "building",
    dimension: 384,
    privacy: "confidential"
  }))

  await expect.poll(async () => {
    const model = (await models()).find((item) => item.key === "ollama/test/384")
    return model && model.pending === 0 && model.covered > 0 && model.covered + model.failed === model.documents
  }, { timeout: 30000 }).toBe(true)

  // A document written after the build finished queues again, so activation retries until the queue is empty.
  const activate = () =>
    request.post(system + "/search/models/activate", { headers: admin, data: { key: "ollama/test/384" } })
  await expect.poll(async () => (await activate()).status(), { timeout: 30000 })
    .toBe(200)
  expect(await models()).toContainEqual(expect.objectContaining({ key: "ollama/test/384", state: "active" }))
}
