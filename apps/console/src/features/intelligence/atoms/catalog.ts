import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import type { catalogEntry } from "@envoyos/protocol/AI"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

const live = EnvoyosApiClient.query("intelligence", "catalog", {})
const examples: ReadonlyArray<typeof catalogEntry.Type> = [
  { provider: "anthropic", model: "claude-sonnet-5-5", input: 2000000, output: 10000000, cached: 100000 },
  { provider: "anthropic", model: "claude-haiku-5-5", input: 100000, output: 500000, cached: 10000 },
  { provider: "openai", model: "gpt-5.3-codex", input: 1750000, output: 14000000, cached: 175000 },
  { provider: "openai", model: "gpt-5.4-mini", input: 750000, output: 4500000, cached: 75000 }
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
