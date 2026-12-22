/**
 * Draft 2020-12 schemas become Effect runtime checks before any paid dispatch.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Generation from "@envoyos/protocol/ai/Generation"
import { Effect, JsonSchema, Schema, SchemaRepresentation } from "effect"

import { reject } from "../Errors.ts"

const compile = Effect.fnUntraced(function*(schema: Schema.JsonObject) {
  if (Buffer.byteLength(JSON.stringify(schema)) > 65536) return yield* reject("Invalid")

  // The JSON Schema readers throw on a document they cannot represent.
  return yield* Effect.try({
    try: () => Schema.is(SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(schema))),
    catch: () => reject("Invalid")
  })
})

/**
 * Compile a stored prompt contract before accepting it or using it for an invocation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const contract = (schema: Schema.JsonObject) => compile(schema)

/**
 * Reject invalid schemas and duplicate tool names before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validators = Effect.fnUntraced(function*(input: typeof Generation.GenerationRequest.Type) {
  const tools = new Map<string, (input: unknown) => boolean>()

  for (const tool of input.tools ?? []) {
    if (tools.has(tool.name)) return yield* reject("Invalid")

    tools.set(tool.name, yield* compile(tool.input))
  }

  return { schema: input.schema ? yield* compile(input.schema) : undefined, tools }
})
