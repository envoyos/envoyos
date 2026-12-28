/**
 * Draft 2020-12 schemas become Effect runtime checks before any paid dispatch, and the subset each provider accepts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Generation from "@envoyos/protocol/ai/Generation"
import { Effect, JsonSchema, Option, Schema, SchemaRepresentation } from "effect"
import { AnthropicStructuredOutput, OpenAiStructuredOutput } from "effect/ai"

import { reject } from "../Errors.ts"

const compile = Effect.fnUntraced(function*(schema: Schema.JsonObject) {
  if (Buffer.byteLength(JSON.stringify(schema)) > 65536) return yield* reject("Invalid")

  // The JSON Schema readers throw on a document they cannot represent. Core never runs an app's regular expressions,
  // which may block; the app checks what it gets back against its own full schema.
  return yield* Effect.try({
    try: () =>
      Schema.is(SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(schema), {
        patterns: "ignore"
      })),
    catch: () => reject("Invalid")
  })
})

const converters = [OpenAiStructuredOutput.toCodecOpenAI, AnthropicStructuredOutput.toCodecAnthropic] as const

// Both providers refuse an object that allows extra properties, which is what Effect writes for a struct, so each
// object with named properties is closed first. `None` for a schema the provider's subset cannot express.
const convert = (converter: typeof converters[number], schema: Schema.JsonObject) =>
  Option.liftThrowable(() => {
    const { ast } = SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(schema), {
      patterns: "ignore",
      onEnter: (node) =>
        node.properties && typeof node.additionalProperties !== "object"
          ? { ...node, additionalProperties: false }
          : node
    })

    // A schema read from JSON needs no services to decode.
    return converter(Schema.make<Schema.Codec<unknown>>(ast))
  })()

/**
 * The schema to send for structured output. An optional property becomes a required one that may be `null`, and
 * `validators` turns the answer back. A schema outside the subset goes as it is, so the provider names what it refuses.
 *
 * @internal
 */
export const wire = (provider: "anthropic" | "openai", schema: Schema.JsonObject) =>
  Option.match(convert(converters[provider === "openai" ? 0 : 1], schema), {
    onNone: () => schema,
    onSome: ({ jsonSchema }) => jsonSchema
  })

// Local models may follow the original schema instead of the sent one, so an answer that already fits stays as it is.
const reader = Effect.fnUntraced(function*(schema: Schema.JsonObject) {
  const fits = yield* compile(schema)
  // Both converters build the same codec, and each refuses schemas the other takes.
  const codec = Option.firstSomeOf(converters.map((converter) => convert(converter, schema)))

  return (value: Schema.Json) =>
    fits(value) ? Option.some(value) : codec.pipe(
      Option.flatMap(({ codec }) => Schema.decodeUnknownOption(codec)(value)),
      Option.filter(Schema.is(Schema.Json)),
      Option.filter(fits)
    )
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
 * Reject invalid schemas and duplicate tool names before dispatch. `schema` reads a structured answer in the shape the
 * caller asked for, or `None` when it breaks the schema.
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

  return { schema: input.schema ? yield* reader(input.schema) : undefined, tools }
})
