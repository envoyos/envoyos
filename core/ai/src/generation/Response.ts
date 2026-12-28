/**
 * Decode provider JSON and incremental server-sent events into one bounded response.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Generation from "@envoyos/protocol/ai/Generation"
import { Effect, Schema } from "effect"

import type { Counts } from "../budgets/Price.ts"
import { reject } from "../Errors.ts"
import type { GatewayRequest } from "../Models.ts"
import { normalizeUsage } from "../runtime/Usage.ts"
import type { validators } from "./Structured.ts"

const optionalText = Schema.optionalKey(Schema.String)

const integer = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 }))

const count = Schema.optionalKey(integer)

const reportedUsage = Schema.Struct({
  input_tokens: count,
  output_tokens: count,
  cache_read_input_tokens: count,
  cache_creation_input_tokens: count,
  prompt_tokens: count,
  completion_tokens: count,
  prompt_tokens_details: Schema.optionalKey(Schema.Struct({ cached_tokens: count })),
  completion_tokens_details: Schema.optionalKey(Schema.Struct({ reasoning_tokens: count }))
})

const message = Schema.Struct({
  content: Schema.optionalKey(Schema.NullOr(Schema.String)),
  tool_calls: Schema.optionalKey(Schema.Array(Schema.Struct({
    index: count,
    id: optionalText,
    function: Schema.Struct({ name: optionalText, arguments: optionalText })
  })))
})

const block = Schema.Struct({
  type: optionalText,
  text: optionalText,
  name: optionalText,
  id: optionalText,
  input: Schema.optionalKey(Schema.JsonObject)
})

const envelope = Schema.fromJsonString(Schema.Struct({
  type: optionalText,
  error: Schema.optionalKey(Schema.Json),
  stop_reason: Schema.optionalKey(Schema.NullOr(Schema.String)),
  text: optionalText,
  choices: Schema.optionalKey(Schema.Array(Schema.Struct({
    delta: Schema.optionalKey(message),
    message: Schema.optionalKey(message),
    finish_reason: Schema.optionalKey(Schema.NullOr(Schema.String))
  }))),
  usage: Schema.optionalKey(Schema.NullOr(reportedUsage)),
  message: Schema.optionalKey(Schema.Struct({ usage: Schema.optionalKey(reportedUsage) })),
  content: Schema.optionalKey(Schema.Array(block)),
  index: count,
  content_block: Schema.optionalKey(block),
  delta: Schema.optionalKey(
    Schema.Struct({ text: optionalText, partial_json: optionalText, stop_reason: optionalText })
  ),
  data: Schema.optionalKey(Schema.Array(Schema.Struct({
    index: count,
    embedding: Schema.optionalKey(Schema.Array(Schema.Finite).check(Schema.isMinLength(1))),
    b64_json: optionalText
  })))
}))

const parse = Schema.decodeUnknownEffect(envelope)

type ToolCall = { id: string; name: string; arguments: string; input?: Schema.JsonObject | undefined }

/**
 * Each stream accumulates only its own tool argument fragments and usage counters. `usage` returns the billable
 * counts reported so far and stays readable after `accept` or `finish` rejects the response. An embedding response
 * must hold one vector per input of the batch, each of the declared length, or `finish` rejects it as `Malformed`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function collector(
  input: GatewayRequest,
  checks: Effect.Success<ReturnType<typeof validators>>,
  streaming: boolean
) {
  let text = ""
  let ended = !streaming
  const vectors: Array<{ readonly index: number; readonly embedding: ReadonlyArray<number> }> = []
  let image: string | undefined
  let reported: typeof reportedUsage.Type = {}
  const calls = new Map<number, ToolCall>()

  const accept = Effect.fnUntraced(function*(raw: string) {
    if (raw === "[DONE]") {
      ended = true

      return ""
    }

    if (streaming && ended) return yield* reject("Malformed")

    const packet = yield* parse(raw).pipe(Effect.mapError(() => reject("Malformed")))
    const choice = packet.choices?.[0]
    const message = choice?.delta ?? choice?.message

    // Keep the usage before any rejection. A cut-off or refused answer is still billed.
    reported = { ...reported, ...packet.message?.usage, ...packet.usage }

    if (
      packet.error || packet.type === "error" || choice?.finish_reason === "length" ||
      choice?.finish_reason === "content_filter" || packet.stop_reason === "max_tokens" ||
      packet.delta?.stop_reason === "max_tokens"
    ) return yield* reject("Malformed")

    if (packet.type === "message_stop") ended = true

    for (const [position, item] of (packet.data ?? []).entries()) {
      if (item.embedding) vectors.push({ index: item.index ?? position, embedding: item.embedding })
    }

    image = packet.data?.[0]?.b64_json ?? image

    let delta = message?.content ?? packet.delta?.text ?? packet.text ?? ""

    for (const [position, tool] of (message?.tool_calls ?? []).entries()) {
      const index = tool.index ?? position
      const previous = calls.get(index)

      calls.set(index, {
        name: tool.function.name ?? previous?.name ?? "",
        id: tool.id ?? previous?.id ?? "",
        arguments: (previous?.arguments ?? "") + (tool.function.arguments ?? "")
      })
    }

    const blocks = packet.content ?? (packet.content_block ? [packet.content_block] : [])

    for (const [position, part] of blocks.entries()) {
      if (part.text) delta += part.text

      if (part.type === "tool_use") {
        calls.set(packet.index ?? position, {
          id: part.id ?? "",
          name: part.name ?? "",
          arguments: "",
          input: part.input
        })
      }
    }

    if (packet.delta?.partial_json) {
      const current = calls.get(packet.index ?? 0)

      if (!current) return yield* reject("Malformed")

      current.arguments += packet.delta.partial_json
    }

    if (calls.size > 64) return yield* reject("Malformed")

    text += delta

    return delta
  })

  const finish = Effect.fnUntraced(function*() {
    if (!ended) return yield* reject("Malformed")

    const tools: Array<typeof Generation.Generation.Type["tools"][number]> = []

    for (const call of calls.values()) {
      const check = checks.tools.get(call.name)
      const args = call.arguments ?
        yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.JsonObject))(call.arguments)
          .pipe(Effect.mapError(() => reject("Malformed"))) :
        call.input

      if (!call.id || !check || !args || !check(args) || tools.some((tool) => tool.id === call.id)) {
        return yield* reject("Malformed")
      }

      tools.push({ id: call.id, name: call.name, input: args })
    }

    const embedding = input.mode === "embedding"
    const ordered = [...vectors].sort((left, right) => left.index - right.index)
    const expected = input.batch?.inputs.length ?? 1
    const dimension = input.batch?.dimension

    if (
      embedding &&
      (ordered.length !== expected ||
        ordered.some((item, position) =>
          item.index !== position || dimension !== undefined && item.embedding.length !== dimension
        ))
    ) return yield* reject("Malformed")

    if (!embedding && (input.mode === "image" ? !image : !text && !tools.length)) return yield* reject("Malformed")

    const object = checks.schema ?
      yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(text).pipe(
        Effect.map(checks.schema),
        Effect.flatMap(Effect.fromOption),
        Effect.mapError(() => reject("Malformed"))
      ) :
      undefined

    return {
      payload: {
        text,
        tools,
        ...embedding && { vectors: ordered.map((item) => item.embedding) },
        ...image && { image },
        ...object !== undefined && { object }
      },
      counts: usage()
    }
  })

  // Embeddings report no output tokens, so they count as zero.
  const usage = (): Counts | undefined =>
    normalizeUsage(input.mode === "embedding" ? { completion_tokens: 0, ...reported } : reported, calls.size)

  return { accept, finish, usage }
}
