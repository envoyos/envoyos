/**
 * Wire contracts for one generation: the gateway request, its mapping from an app prompt, and the result and stream.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ImageMediaType, type Prompt, Tool } from "@envoyos/sdk/Intelligence"
import { Schema } from "effect"

import { modelName } from "../Identifiers.ts"
import { Count, Mode, Positive, Privacy } from "./Profiles.ts"

export { Chunk, Generation } from "@envoyos/sdk/Intelligence"

/**
 * One logical invocation. The caller supplies a unique key with no prompt content.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GenerationRequest = Schema.Struct({
  key: modelName,
  profile: modelName,
  prompt: Schema.NonEmptyString.check(Schema.isMaxLength(1000000)),
  mode: Schema.optionalKey(Mode),
  privacy: Schema.optionalKey(Privacy),
  maxTokens: Schema.optionalKey(Positive),
  system: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(100000))),
  maxCost: Schema.optionalKey(Count),
  schema: Schema.optionalKey(
    Schema.JsonObject.annotate({
      description: "Open by design: a JSON Schema document the structured output must match."
    })
  ),
  media: Schema.optionalKey(Schema.Struct({
    mime: Schema.Literals([...ImageMediaType.literals, "audio/mpeg", "audio/wav"]),
    base64: Schema.NonEmptyString.check(Schema.isMaxLength(12000000), Schema.isPattern(/^[a-zA-Z0-9+/]+={0,2}$/))
  })),
  tools: Schema.optionalKey(Schema.Array(Tool).check(Schema.isMaxLength(64))),
  revision: Schema.optionalKey(Positive)
})

/**
 * Map an installed application's prompt to one gateway request. `schema` applies only in structured mode.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fromPrompt = (
  prompt: typeof Prompt.Type,
  selected: typeof Mode.Type,
  schema?: Schema.JsonObject
): typeof GenerationRequest.Type => ({
  key: prompt.key,
  profile: prompt.role,
  ...(prompt.assignment ? { revision: prompt.assignment.revision } : {}),
  prompt: prompt.input,
  privacy: prompt.privacy,
  mode: selected,
  ...(prompt.maxOutputTokens !== undefined ? { maxTokens: prompt.maxOutputTokens } : {}),
  ...(prompt.maxCost !== undefined ? { maxCost: prompt.maxCost } : {}),
  ...(prompt.system ? { system: prompt.system } : {}),
  ...(prompt.tools ? { tools: prompt.tools } : {}),
  ...(prompt.image ? { media: prompt.image } : {}),
  ...(schema ? { schema } : {})
})
