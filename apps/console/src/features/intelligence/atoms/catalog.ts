import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import type { catalogEntry } from "@envoyos/protocol/ai/Catalog"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

const live = EnvoyosApiClient.query("intelligence", "catalog", {})
const capabilities = { tools: true, structured: true, vision: true }
const examples: ReadonlyArray<typeof catalogEntry.Type> = [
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

/**
 * Preview never requests a live owner session.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogAtom = Atom.family((preview: boolean) =>
  Atom.make((get) => preview ? Effect.succeed(examples) : get.result(live))
)

const local = EnvoyosApiClient.query("intelligence", "localModels", {})

/**
 * Contact the local server only when an owner selects Ollama.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const localModelsAtom = Atom.family((mode: "idle" | "preview" | "live") =>
  Atom.make((get) =>
    mode === "live" ? get.result(local) : Effect.succeed(mode === "preview" ? ["llama3.2", "qwen3:8b"] : [])
  )
)
