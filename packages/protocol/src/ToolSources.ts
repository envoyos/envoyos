/**
 * Validate the catalog in an offline tool release.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import type { toolRelease } from "./Integrations.ts"

type Release = typeof toolRelease.Type
const object = Schema.is(Schema.JsonObject)
const array = (v: unknown) => Array.isArray(v) ? v.filter(object) : []
const record = (v: unknown): Schema.JsonObject => object(v) ? v : {}

/**
 * Read the immutable operation identifiers in a signed source document.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function toolSources({ format, document, host }: Release) {
  const names = new Set<string>()
  const add = (name: unknown) => {
    if (typeof name !== "string" || names.has(name)) return false
    names.add(name)
    return true
  }
  if (format === "openapi") {
    if (
      !String(document.openapi).startsWith("3.") || array(document.servers).length !== 1 ||
      URL.parse(String(array(document.servers)[0].url))?.origin !== host
    ) return
    for (const route of Object.values(record(document.paths))) {
      if (record(route).servers) return
      for (const [method, operation] of Object.entries(record(route))) {
        if (!["get", "post", "patch", "put", "delete"].includes(method)) continue
        if (record(operation).servers || !add(record(operation).operationId)) return
      }
    }
  } else if (format === "graphql") {
    const schema = record(record(document.data ?? document).__schema)
    for (const type of array(schema.types)) {
      if (
        typeof type.name !== "string" ||
        ![record(schema.queryType).name, record(schema.mutationType).name].includes(type.name)
      ) continue
      for (const field of array(type.fields)) if (!add(field.name)) return
    }
  } else {
    for (const tool of array(record(document.result ?? document).tools)) {
      if (!object(tool.inputSchema) || !add(tool.name)) return
    }
  }
  return names
}
