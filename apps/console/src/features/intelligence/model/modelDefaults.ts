/**
 * Where a new profile's settings start, from what the catalog says about its model.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogEntry } from "@envoyos/protocol/ai/Catalog"
import { Mode, type Profile, type Provider } from "@envoyos/protocol/ai/Profiles"

import type { ModelProfileValues } from "./modelProfileForm.ts"

type Values = typeof ModelProfileValues.Encoded

// Ollama lists models without saying what they do. These names are the common ones that only return vectors.
const embeds = /embed|minilm|\bbge\b/i

// Apps send their work as `confidential`, so a model without it refuses them. Private data stays the owner's choice.
const receives: Values["privacy"] = ["public", "internal", "confidential"]

/**
 * The settings that follow the model: its catalog entry, or the saved profile while its model stays the same.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function modelDefaults(
  model: string,
  entry: typeof CatalogEntry.Type | undefined,
  saved: typeof Profile.Type | undefined
): Pick<Values, "context" | "maxTokens" | "modes" | "streaming" | "tools"> {
  if (saved) {
    return {
      context: String(saved.context),
      maxTokens: String(saved.maxTokens),
      modes: saved.modes,
      streaming: saved.streaming,
      tools: saved.tools ?? false
    }
  }

  const context = Math.min(entry?.context ?? 96000, 96000)
  const vectors = !entry && embeds.test(model)

  return {
    context: String(context),
    maxTokens: String(Math.min(entry?.maxTokens ?? 8000, 8000, context)),
    modes: vectors ?
      ["embedding"] :
      Mode.literals.filter((item) =>
        item === "text" || item === "structured" && !!entry?.structured || item === "vision" && !!entry?.vision
      ),
    streaming: !vectors,
    tools: !!entry?.tools
  }
}

/**
 * The form's values for `model`: the saved profile's own settings, then what follows from the model.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function profileValues(
  { name, model, provider, entry, current }: {
    name: string
    model: string
    provider: typeof Provider.Type | undefined
    entry: typeof CatalogEntry.Type | undefined
    current: typeof Profile.Type | undefined
  }
): Values {
  const same = current?.provider === provider && current?.model === model

  return {
    name,
    model,
    concurrency: String(current?.concurrency ?? 2),
    privacy: current?.privacy ?? receives,
    enabled: current?.enabled ?? true,
    dimension: current?.dimension === undefined ? "" : String(current.dimension),
    ...modelDefaults(model, entry, same ? current : undefined)
  }
}
