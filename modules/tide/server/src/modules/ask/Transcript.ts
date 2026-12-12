// Conversions between what the model streams, what tide stores, and what the model reads back: a stored conversation
// is the only history a turn sends, so these decide what the model remembers of earlier turns.
import type { Message, MessagePart } from "@envoyos/tide-domain/ask/Conversation"
import { type TokenUsage, tokenUsage } from "@envoyos/tide-domain/models/Prices"
import * as Prompt from "effect/ai/Prompt"
import * as Response from "effect/ai/Response"

/**
 * A model round's parts as stored: its text and tool calls with their results. A round cut off keeps the text it was
 * writing as far as it got; a tool call without a result is dropped, since the model can't be shown a call that never
 * answered.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const storedParts = (parts: ReadonlyArray<Response.AnyPart>): ReadonlyArray<MessagePart> => {
  const open = new Set<string>()
  for (const part of parts) {
    if (part.type === "text-start") open.add(part.id)
    if (part.type === "text-end") open.delete(part.id)
  }
  const closed = [...parts, ...[...open].map((id) => Response.makePart("text-end", { id }))]

  const stored: Array<MessagePart> = []
  for (const message of Prompt.fromResponseParts(closed).content) {
    if (message.role !== "assistant" && message.role !== "tool") continue
    for (const part of message.content) {
      if (part.type === "text") stored.push({ type: "text", text: part.text })
      if (part.type === "tool-call") {
        stored.push({ type: "toolCall", id: part.id, name: part.name, params: part.params })
      }
      if (part.type === "tool-result") {
        stored.push({
          type: "toolResult",
          id: part.id,
          name: part.name,
          result: part.result,
          isFailure: part.isFailure
        })
      }
    }
  }

  const answered = new Set(stored.flatMap((part) => part.type === "toolResult" ? [part.id] : []))
  return stored.filter((part) => part.type !== "toolCall" || answered.has(part.id))
}

/**
 * A stored conversation as the model reads it: each owner message as a user message, the post from X it carried before
 * its words; each round's text and tool calls as the assistant's, their results as the tool's. Angles, memory
 * proposals and errors are the owner's view and are left out.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const promptOf = (messages: ReadonlyArray<Message>): Prompt.Prompt => {
  const encoded: Array<Prompt.MessageEncoded> = []
  for (const message of messages) {
    if (message.role === "user") {
      // The post from X goes first, on its own, so the owner's words are always the turn's last user message.
      for (const part of message.parts) {
        if (part.type === "xPost") encoded.push({ role: "user", content: part.text })
      }
      const text = message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")
      if (text.length > 0) encoded.push({ role: "user", content: text })
      continue
    }

    const assistant: Array<Prompt.AssistantMessagePartEncoded> = []
    const results: Array<Prompt.ToolResultPartEncoded> = []
    for (const part of message.parts) {
      if (part.type === "text") assistant.push({ type: "text", text: part.text })
      if (part.type === "toolCall") {
        assistant.push({ type: "tool-call", id: part.id, name: part.name, params: part.params })
      }
      if (part.type === "toolResult") {
        results.push({
          type: "tool-result",
          id: part.id,
          name: part.name,
          result: part.result,
          isFailure: part.isFailure
        })
      }
    }
    if (assistant.length > 0) encoded.push({ role: "assistant", content: assistant })
    if (results.length > 0) encoded.push({ role: "tool", content: results })
  }
  return Prompt.make(encoded)
}

/**
 * What a round used: its finish part's tokens; for a round the provider started but that was cut off before it
 * finished, an estimate of a token per 4 characters of what was sent (all as uncached input) and what arrived, so a
 * turn stopped early is never free; nothing for a round the provider never started.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const usageOf = (parts: ReadonlyArray<Response.AnyPart>, prompt: Prompt.Prompt): TokenUsage => {
  const finish = parts.find((part) => part.type === "finish")
  if (finish?.type === "finish") return tokenUsage(finish.usage)
  if (!parts.some((part) => part.type === "response-metadata")) {
    return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  }
  let received = 0
  for (const part of parts) {
    if (part.type === "text-delta") received += part.delta.length
    if (part.type === "tool-call") received += JSON.stringify(part.params).length
  }
  return {
    inputTokens: Math.ceil(JSON.stringify(prompt.content).length / 4),
    outputTokens: Math.ceil(received / 4),
    cacheReadTokens: 0,
    cacheWriteTokens: 0
  }
}
