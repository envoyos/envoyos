/**
 * The rules a manifest's `provides` and `uses` follow beyond their schemas. `Manifest` applies them.
 * @stability unstable
 * @since 0.0.1
 */
import { JsonSchema, Schema, SchemaRepresentation } from "effect"

import type { Declaration } from "../Jobs.ts"
import { type Provided, type Use, versioned } from "../Operations.ts"

type Job = typeof Declaration.Type

const delivery = (app: string, topic: string, version: number) => ({
  event: "00000000-0000-4000-8000-000000000000",
  app,
  topic,
  version,
  resource: { kind: "item", id: "1", revision: 1 },
  fields: {},
  occurred: 0
})

/**
 * Whether a job contract accepts `value`. Core checks job inputs the same way.
 * @internal
 */
export const accepts = (schema: Schema.JsonObject, value: unknown) =>
  Schema.is(SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(schema)))(value)

const at = (path: ReadonlyArray<PropertyKey>, issue: string): Schema.FilterIssue => ({ path, issue })

/**
 * The first rule `provides` and `uses` break in a manifest, at its path, or `undefined`. `capabilities` lists every
 * required and optional capability.
 * @internal
 */
export const violation = (manifest: {
  readonly id: string
  readonly profile?: string | undefined
  readonly capabilities: ReadonlyArray<string>
  readonly jobs?: ReadonlyArray<Job> | undefined
  readonly resources?: ReadonlyArray<{ readonly name: string }> | undefined
  readonly provides?: ReadonlyArray<Provided> | undefined
  readonly uses?: ReadonlyArray<Use> | undefined
}): Schema.FilterIssue | undefined => {
  const { id, profile, capabilities, jobs, resources, provides, uses } = manifest
  const missing = (path: ReadonlyArray<PropertyKey>, grant: string) =>
    capabilities.includes(grant) ? undefined : at(path, "Declare the capability " + grant)

  if (provides?.length) {
    if (profile !== "background") return at(["provides"], "Choose the background profile to provide operations")

    const denied = missing(["provides"], "jobs.run")
    if (denied) return denied
  }

  for (const [index, operation] of (provides ?? []).entries()) {
    const path = ["provides", index]
    const label = operation.name + "@" + operation.version
    const definition = jobs?.find((item) => item.name === operation.job)

    if (!definition || definition.intervalMinutes || definition.recurring) {
      return at([...path, "job"], "Provide " + label + " through an on-demand job")
    }
    if (definition.input.type !== "object" || definition.output.type !== "object") {
      return at([...path, "job"], "Provide " + label + " through a job with object input and output")
    }
    // Agents reach a provider through the caller's operation links, which only an `apps` offer creates.
    if (operation.audiences.includes("agents") && !operation.audiences.includes("apps")) {
      return at(
        [...path, "audiences"],
        "Offer " + operation.name + " to apps too, since agents call it through app links"
      )
    }

    const tools = operation.audiences.includes("mcp") ? missing([...path, "audiences"], "mcp.tools") : undefined
    if (tools) return tools
    if (operation.resource && !resources?.some((item) => item.name === operation.resource)) {
      return at([...path, "resource"], "Declare the resource " + operation.resource)
    }

    const replacement = operation.deprecated?.replacement
    if (replacement && !provides?.some((item) => versioned(item) === versioned(replacement))) {
      return at([...path, "deprecated", "replacement"], "Provide the replacement " + versioned(replacement))
    }
  }

  for (const [index, use] of (uses ?? []).entries()) {
    const path = ["uses", index]
    if (use.app === id) return at([...path, "app"], "An app cannot use itself")

    for (
      const [grant, key, section] of [
        ["apps.call", "operations", use.operations],
        ["events.subscribe", "events", use.events],
        ["search.query", "search", use.search],
        ["references.resolve", "references", use.references],
        ["storage.objects.write", "files", use.files]
      ] as const
    ) {
      const denied = section ? missing([...path, key], grant) : undefined
      if (denied) return denied
    }

    for (const [event, subscription] of (use.events ?? []).entries()) {
      const definition = jobs?.find((item) => item.name === subscription.job)

      if (
        !definition || definition.input.type !== "object" ||
        !accepts(definition.input, delivery(use.app, subscription.topic, subscription.version))
      ) return at([...path, "events", event, "job"], "Event job " + subscription.job + " must accept an event delivery")
    }
  }

  return undefined
}
