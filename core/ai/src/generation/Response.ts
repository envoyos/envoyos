/**
 * Decode provider JSON and incremental server-sent events into one bounded response.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as AI from "@envoyos/protocol/AI"
import { Effect, Schema } from "effect"

import type { Counts } from "../budgets/Price.ts"
import { reject } from "../Errors.ts"
import type { validators } from "./Structured.ts"

const optionalText = Schema.optionalKey(Schema.String)

const integer = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 }))

const count = Schema.optionalKey(integer)

const usage = Schema.Struct({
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
  usage: Schema.optionalKey(Schema.NullOr(usage)),
  message: Schema.optionalKey(Schema.Struct({ usage: Schema.optionalKey(usage) })),
  content: Schema.optionalKey(Schema.Array(block)),
  index: count,
  content_block: Schema.optionalKey(block),
  delta: Schema.optionalKey(
    Schema.Struct({ text: optionalText, partial_json: optionalText, stop_reason: optionalText })
  ),
  data: Schema.optionalKey(Schema.Array(Schema.Struct({
    embedding: Schema.optionalKey(Schema.Array(Schema.Finite).check(Schema.isMinLength(1))),
    b64_json: optionalText
  })))
}))

const parse = Schema.decodeUnknownEffect(envelope)

type Call = { id: string; name: string; arguments: string; input?: Schema.JsonObject | undefined }

/**
 * Each stream accumulates only its own tool argument fragments and usage counters.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function collector(
  input: typeof AI.request.Type,
  checks: Effect.Success<ReturnType<typeof validators>>,
  streaming: boolean
) {
  let text = ""
  let ended = !streaming
  let vector: ReadonlyArray<number> | undefined
  let image: string | undefined
  let reported: typeof usage.Type = {}
  const calls = new Map<number, Call>()

  const accept = Effect.fnUntraced(function*(raw: string) {
    if (raw === "[DONE]") {
      ended = true

      return ""
    }

    if (streaming && ended) return yield* reject("Malformed")

    const packet = yield* parse(raw).pipe(Effect.mapError(() => reject("Malformed")))
    const choice = packet.choices?.[0]
    const message = choice?.delta ?? choice?.message

    if (
      packet.error || packet.type === "error" || choice?.finish_reason === "length" ||
      choice?.finish_reason === "content_filter" || packet.stop_reason === "max_tokens" ||
      packet.delta?.stop_reason === "max_tokens"
    ) return yield* reject("Malformed")

    if (packet.type === "message_stop") ended = true

    reported = { ...reported, ...packet.message?.usage, ...packet.usage }
    vector = packet.data?.[0]?.embedding ?? vector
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

    const tools: Array<typeof AI.result.Type["tools"][number]> = []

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

    if (input.mode === "embedding" ? !vector : input.mode === "image" ? !image : !text && !tools.length) {
      return yield* reject("Malformed")
    }

    const object = checks.schema ?
      yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(text)
        .pipe(Effect.mapError(() => reject("Malformed"))) :
      undefined

    if (checks.schema && !checks.schema(object)) return yield* reject("Malformed")

    let counts: Counts | undefined
    const cached = reported.cache_read_input_tokens ?? reported.prompt_tokens_details?.cached_tokens ?? 0
    const output = reported.output_tokens ?? reported.completion_tokens ?? (input.mode === "embedding" ? 0 : undefined)
    const tokens = reported.prompt_tokens ?? (reported.input_tokens === undefined ?
      undefined :
      reported.input_tokens + cached + (reported.cache_creation_input_tokens ?? 0))

    if (tokens !== undefined && output !== undefined) {
      if (cached > tokens || tokens > 2147483647) return yield* reject("Malformed")

      counts = {
        input: tokens,
        ...(reported.cache_creation_input_tokens && { cacheWrite: reported.cache_creation_input_tokens }),
        output,
        cached,
        tools: tools.length,
        reasoning: reported.completion_tokens_details?.reasoning_tokens ?? 0
      }
    }

    return {
      payload: { text, tools, ...vector && { vector }, ...image && { image }, ...object !== undefined && { object } },
      counts
    }
  })

  return { accept, finish }
}
