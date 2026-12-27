/**
 * The intelligence slice: provider keys, the model catalog, profiles, declared roles, budgets, spend, AI requests,
 * evaluations, the instruction library and memories, plus the agents and MCP parts from `agents.ts`. Every row is
 * derived from the cast and the tab's `now`, so a reload and a replayed action build the same slice.
 * @stability unstable
 * @since 0.0.1
 */
import type { DeclaredRole } from "@envoyos/api/Intelligence"
import type { CatalogEntry } from "@envoyos/protocol/ai/Catalog"
import type { Connection } from "@envoyos/protocol/ai/Connections"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import type { CostRow, RequestRecord } from "@envoyos/protocol/AIBudgets"
import type { Evaluation } from "@envoyos/protocol/Knowledge"
import type { Instruction, MemoryRecord } from "@envoyos/protocol/Library"

import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import { type AgentsSlice, agentsSlice, type McpSlice, mcpSlice } from "./agents.ts"
import { type BudgetPolicy, spend } from "./spend.ts"
import { tideContent } from "./tideTools.ts"

/**
 * The intelligence slice. `failing` lists the provider keys whose test the provider refuses.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface IntelligenceSlice {
  readonly connections: ReadonlyArray<typeof Connection.Type>
  readonly failing: ReadonlyArray<string>
  readonly catalog: ReadonlyArray<typeof CatalogEntry.Type>
  readonly localModels: ReadonlyArray<string>
  readonly profiles: ReadonlyArray<typeof Profile.Type>
  readonly roles: ReadonlyArray<typeof DeclaredRole.Type>
  readonly budgets: ReadonlyArray<BudgetPolicy>
  readonly costs: ReadonlyArray<typeof CostRow.Type>
  readonly requests: ReadonlyArray<typeof RequestRecord.Type>
  readonly evaluations: ReadonlyArray<typeof Evaluation.Type>
  readonly instructions: ReadonlyArray<typeof Instruction.Type>
  readonly memories: ReadonlyArray<typeof MemoryRecord.Type>
  readonly agents: AgentsSlice
  readonly mcp: McpSlice
}

const day = 86_400_000

const capabilities = { tools: true, structured: true, vision: true }

// The catalog sample Console showed before the typed preview, with prices in microdollars per million tokens.
const catalog: ReadonlyArray<typeof CatalogEntry.Type> = [
  {
    ...capabilities,
    provider: "anthropic",
    model: "claude-sonnet-5-5",
    input: 2000000,
    output: 10000000,
    cached: 100000
  },
  { ...capabilities, provider: "anthropic", model: "claude-haiku-5-5", input: 100000, output: 500000, cached: 10000 },
  { ...capabilities, provider: "openai", model: "gpt-5.3-codex", input: 1750000, output: 14000000, cached: 175000 },
  { ...capabilities, provider: "openai", model: "gpt-5.4-mini", input: 750000, output: 4500000, cached: 75000 },
  { ...capabilities, provider: "google", model: "gemini-2.5-flash", input: 300000, output: 2500000 },
  { ...capabilities, provider: "google", model: "gemini-2.5-pro", input: 1250000, output: 10000000 },
  { provider: "openrouter", model: "anthropic/claude-sonnet-4", input: 3000000, output: 15000000 },
  { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct", input: 100000, output: 100000 }
]

const draftProfile = (connection: string): typeof Profile.Type => ({
  name: "smart",
  model: "claude-sonnet-5-5",
  provider: "anthropic",
  enabled: true,
  revision: 3,
  default: "smart",
  roles: [{ app: "tide", role: "drafting", allowExternal: true }],
  apps: [],
  connection,
  streaming: true,
  tools: true,
  privacy: ["internal"],
  aliases: [],
  maxTokens: 8000,
  context: 96000,
  modes: ["text", "vision", "structured"],
  pricing: { revision: 1, input: 2000000, output: 10000000 }
})

const smallProfile = (connection: string): typeof Profile.Type => ({
  name: "fast",
  model: "claude-haiku-5-5",
  provider: "anthropic",
  enabled: true,
  revision: 2,
  default: "fast",
  roles: [
    { app: "tide", role: "classification", allowExternal: true },
    { app: "drive", role: "tagging", allowExternal: true },
    { app: "system", role: "console-filter" }
  ],
  apps: [],
  connection,
  streaming: true,
  tools: true,
  privacy: ["internal"],
  aliases: [],
  maxTokens: 2000,
  context: 96000,
  modes: ["text", "vision", "structured"],
  pricing: { revision: 1, input: 100000, output: 500000 }
})

const embeddingProfiles: ReadonlyArray<typeof Profile.Type> = [
  {
    name: "search-embeddings",
    model: "nomic-embed-text",
    provider: "ollama",
    enabled: true,
    revision: 1,
    roles: [{ app: "system", role: "search-embedding" }],
    apps: [],
    streaming: false,
    tools: false,
    privacy: ["internal", "confidential", "private"],
    aliases: [],
    maxTokens: 1,
    context: 8192,
    modes: ["embedding"],
    dimension: 768
  },
  {
    name: "search-small",
    model: "all-minilm",
    provider: "ollama",
    enabled: true,
    revision: 1,
    apps: [],
    streaming: false,
    tools: false,
    privacy: ["internal", "confidential", "private"],
    aliases: [],
    maxTokens: 1,
    context: 512,
    modes: ["embedding"],
    dimension: 384
  }
]

const researchProfile = (connection: string): typeof Profile.Type => ({
  name: "research",
  model: "gpt-5.4-mini",
  provider: "openai",
  connection,
  enabled: false,
  revision: 1,
  apps: ["photos"],
  modes: ["text"],
  context: 96000,
  maxTokens: 2000,
  aliases: [],
  privacy: ["internal"],
  streaming: true,
  pricing: { revision: 1, input: 750000, output: 4500000 }
})

// The server names an installed app in role grants and allowlists by its installation id, as `roles` declares it.
// The builders above name apps by slug; `system` has no installation and keeps its name.
const byInstallation = (cast: Cast) => {
  const ids = new Map(cast.platform.apps.map((app) => [app.slug, app.id]))
  const id = (app: string) => ids.get(app) ?? app

  return (profile: typeof Profile.Type): typeof Profile.Type => ({
    ...profile,
    apps: profile.apps.map(id),
    ...profile.roles && { roles: profile.roles.map((grant) => ({ ...grant, app: id(grant.app) })) }
  })
}

const profilesOf = (cast: Cast): ReadonlyArray<typeof Profile.Type> => profilesBySlug(cast).map(byInstallation(cast))

const profilesBySlug = (cast: Cast): ReadonlyArray<typeof Profile.Type> => {
  const anthropic = cast.intelligence.providers.find((item) => item.provider === "anthropic")
  const openai = cast.intelligence.providers.find((item) => item.provider === "openai")

  if (!anthropic) return []
  if (cast.scenario === "setup") return [draftProfile(anthropic.id)]

  const household = [
    draftProfile(anthropic.id),
    smallProfile(anthropic.id),
    ...embeddingProfiles,
    ...openai ? [researchProfile(openai.id)] : []
  ]
  if (cast.scenario !== "heavy") return household

  return [
    ...household,
    ...Array.from({ length: 15 }, (_, index): typeof Profile.Type => ({
      ...smallProfile(anthropic.id),
      name: "assist-" + (index + 1),
      default: null,
      revision: 1,
      roles: [{ app: "app-" + (index + 1), role: "assist" }]
    }))
  ]
}

const rolesOf = (cast: Cast): ReadonlyArray<typeof DeclaredRole.Type> =>
  cast.platform.apps.flatMap((app) => {
    const role = (role: string, title: string, modes: typeof DeclaredRole.Type["modes"], streaming: boolean) => ({
      app: app.id,
      name: app.name,
      role,
      title,
      modes,
      streaming,
      tools: false
    })
    if (app.slug === "tide") {
      return [
        role("drafting", "Draft posts and replies", ["text", "structured"], true),
        role("classification", "Classify mentions", ["structured"], false)
      ]
    }
    if (app.slug === "drive") return [role("tagging", "Tag documents", ["structured", "vision"], false)]
    if (app.slug === "photos") return [role("classification", "Describe photos", ["vision", "structured"], false)]

    return app.web && app.slug.startsWith("app-") ? [role("assist", "Assist in the app", ["text"], true)] : []
  })

const evaluationsOf = (cast: Cast, now: number): ReadonlyArray<typeof Evaluation.Type> =>
  cast.scenario === "household" || cast.scenario === "heavy"
    ? [{
      id: previewId("aiRequest", 9000),
      created: now - 3 * day,
      app: "tide",
      report: [
        {
          profile: "smart",
          name: "Draft a reply",
          duration: 1840,
          success: true,
          request: previewId("aiRequest", 9001),
          model: "claude-sonnet-5-5",
          revision: 3,
          schemaValid: true,
          accuracy: 0.92,
          citations: null,
          cost: 2282,
          tools: []
        },
        { profile: "fast", name: "Draft a reply", duration: 640, success: false, reason: "Too short" }
      ]
    }]
    : []

// Tide's published skills and prompts, from its release manifest.
const instructionsOf = (cast: Cast): ReadonlyArray<typeof Instruction.Type> =>
  cast.platform.apps.some((app) => app.slug === "tide") && cast.scenario !== "setup"
    ? tideContent.filter((item) => item.kind === "Skill" || item.kind === "Prompt").map((item) => ({
      kind: item.kind === "Skill" ? "skill" : "prompt",
      name: item.name,
      description: item.description,
      revision: 1,
      enabled: true,
      scope: "application",
      apps: ["tide"],
      content: item.description
    }))
    : []

const memoriesOf = (cast: Cast): ReadonlyArray<typeof MemoryRecord.Type> =>
  cast.scenario === "household" || cast.scenario === "heavy"
    ? [
      ["Prefers short replies without hashtags.", true, true],
      ["Posts about product launches on Tuesdays.", true, false],
      ["Might want a weekly digest on Sunday evening.", false, false]
    ].map(([content, confirmed, pinned], index) => ({
      id: previewId("aiRequest", 9100 + index),
      app: "tide",
      scope: "personal",
      category: "preferences",
      content: content as string,
      source: "Tide cycle",
      confidence: confirmed ? 0.9 : 0.55,
      inferred: !confirmed,
      pinned: pinned as boolean,
      revision: 1,
      confirmed: confirmed as boolean
    }))
    : []

/**
 * Build the intelligence slice from the cast and the tab's `now`. A fresh install has no keys, spend or agents.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const intelligence = (cast: Cast, now: number): IntelligenceSlice => {
  const { budgets, costs, requests } = spend(cast, now)

  return {
    connections: cast.intelligence.providers.map((provider, index) => ({
      id: provider.id,
      provider: provider.provider,
      name: provider.name,
      createdAt: now - (index + 3) * day,
      lastUsedAt: now - (index + 1) * 3_600_000,
      enabled: true
    })),
    failing: [],
    catalog,
    localModels: cast.scenario === "household" || cast.scenario === "heavy" ? ["nomic-embed-text", "all-minilm"] : [],
    profiles: profilesOf(cast),
    roles: rolesOf(cast),
    budgets,
    costs,
    requests,
    evaluations: evaluationsOf(cast, now),
    instructions: instructionsOf(cast),
    memories: memoriesOf(cast),
    agents: agentsSlice(cast, now),
    mcp: mcpSlice(cast, now)
  }
}
