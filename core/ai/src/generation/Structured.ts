/**
 * Draft 2020-12 schemas become Effect runtime checks before any paid dispatch.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as AI from "@envoyos/protocol/AI"
import { Effect, JsonSchema, Schema, SchemaRepresentation } from "effect"

import { reject } from "../Errors.ts"

const compile = (schema: Schema.JsonObject) => {
  if (Buffer.byteLength(JSON.stringify(schema)) > 65536) throw reject("Invalid")

  const document = JsonSchema.fromSchemaDraft2020_12(schema)
  const validator = SchemaRepresentation.fromJsonSchemaDocument(document)

  return Schema.is(validator)
}

/**
 * Compile a stored prompt contract before accepting it or using it for an invocation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const contract = (schema: Schema.JsonObject) =>
  Effect.try({ try: () => compile(schema), catch: () => reject("Invalid") })

/**
 * Reject invalid schemas and duplicate tool names before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validators = (input: typeof AI.request.Type) => Effect.try({
  try: () => {
    const tools = new Map(input.tools?.map((tool) => [tool.name, compile(tool.input)]))

    if (tools.size !== (input.tools?.length ?? 0)) throw reject("Invalid")

    return { schema: input.schema ? compile(input.schema) : undefined, tools }
  },
  catch: () => reject("Invalid")
})
