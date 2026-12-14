/**
 * Versioned declarations shared by the CLI, applications and host.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { capability, Discovery } from "./Capability.ts"
import { applicationId, modelName } from "./Identifiers.ts"

/**
 * Safe public name shared by release defaults, owner overrides and operator locks.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const displayName = Schema.NonEmptyString.check(Schema.isMaxLength(128), Schema.isPattern(/\S/))
const names = Schema.Array(capability)

/**
 * The application version is independent of the manifest wire version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct({
  format: Schema.Literal(1),
  id: applicationId,
  name: displayName,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  version: Schema.String.check(
    Schema.isPattern(/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/)
  ),
  icon: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/))),
  surfaces: Schema.optionalKey(Schema.Array(Schema.Literals(["web", "worker", "api"]))),
  resources: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ name: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)), label: displayName })
    )
  ),
  intelligence: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      role: modelName,
      title: displayName,
      modes: Schema.Array(Schema.Literals(["text", "structured", "embedding"])).check(Schema.isMinLength(1)),
      streaming: Schema.Boolean,
      tools: Schema.Boolean
    })).check(Schema.isMaxLength(64))
  ),
  capabilities: Schema.Struct({ required: names, optional: names })
}).check(Schema.makeFilter(({ capabilities, resources, surfaces, intelligence }) => {
  const all = [...capabilities.required, ...capabilities.optional]

  if (new Set(all).size !== all.length) return "Declare each capability once"
  if (intelligence?.length) {
    if (!all.includes("intelligence.use")) return "Declare intelligence.use for model roles"
    if (new Set(intelligence.map((item) => item.role)).size !== intelligence.length) return "Duplicate model role"
  }
  if (resources && new Set(resources.map((r) => r.name)).size !== resources.length) return "Duplicate resource"
  if (surfaces && (!surfaces.length || new Set(surfaces).size !== surfaces.length)) return "Expected unique surfaces"

  return true
}))

/**
 * Validated public application metadata.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Manifest = typeof Manifest.Type

/**
 * Validate an author declaration at startup and preserve its capability literals for discovery.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const Application = {
  make<const A extends Omit<Manifest, "format">>(input: A) {
    const manifest = { ...input, format: 1 as const }

    Schema.decodeUnknownSync(Manifest)(manifest, { onExcessProperty: "error" })

    return manifest
  }
}

/**
 * Query only declared operations. A dynamic or untrusted name outside the declaration fails closed.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fnUntraced(function*<A extends Manifest>(
  application: A,
  name: NoInfer<A["capabilities"]["required" | "optional"][number]>
) {
  const { required, optional } = application.capabilities

  if (!required.includes(name) && !optional.includes(name)) return { _tag: "Denied" } as const

  return yield* (yield* Discovery).lookup(name)
})
