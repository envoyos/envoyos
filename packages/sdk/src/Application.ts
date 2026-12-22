/**
 * Author and host operations on an application manifest: declaring it, discovering its capabilities and its sleep
 * policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { Discovery } from "./Capability.ts"
import { Manifest } from "./Manifest.ts"

/**
 * Whether the host may stop an idle installation until its next job is due. Only background apps with no web surface
 * qualify. Core calls `/envoyos/document` on an app that declares `sharing.documents`, and `/envoyos/resolve` on an app
 * with a resource that resolves references, so such an app stays running. The host still keeps paused, pending and
 * restoring installations out of the sleep policy.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const sleeps = (manifest: Manifest): boolean =>
  manifest.profile === "background" && !manifest.surfaces?.includes("web") &&
  !manifest.capabilities.required.includes("sharing.documents") &&
  !manifest.capabilities.optional.includes("sharing.documents") &&
  !manifest.resources?.some((resource) => resource.resolve)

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
  name: NoInfer<A["capabilities"]["required" | "optional"][number]>,
  resource?: string
) {
  const { required, optional } = application.capabilities

  if (!required.includes(name) && !optional.includes(name)) return { _tag: "Denied" } as const

  return yield* (yield* Discovery).lookup(name, resource)
})
