import { appName } from "../../../lib/identity.ts"
// A conversation as the sheet shows it: your messages, and Tide's turns (every model round between two of yours,
// merged) as blocks in the order they arrived: text, the tools it used, angle cards and "Save this?". Built from the
// stored thread, then from a run's AG-UI events, the same way, so a turn reads the same before and after a reload.
import {
  type Angle,
  ANGLES_EVENT,
  AnglesEvent,
  MEMORY_EVENT,
  MemoryProposalEvent
} from "@envoyos/tide-domain/ask/Angles"
import type { Message } from "@envoyos/tide-domain/ask/Conversation"
import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

/** A tool the model called: what it asked (while streaming, the arguments' text so far) and what came back. */
export interface ToolRow {
  readonly id: string
  readonly name: string
  readonly state: "running" | "done" | "failed"
  readonly params: unknown
  readonly result: unknown
}

export type Block =
  | { readonly _tag: "Text"; readonly id: string; readonly text: string }
  | { readonly _tag: "Tools"; readonly id: string; readonly rows: ReadonlyArray<ToolRow> }
  | { readonly _tag: "Angles"; readonly id: string; readonly angles: ReadonlyArray<Angle> }
  | { readonly _tag: "Proposal"; readonly id: string; readonly entry: MemoryEntry }

export interface YouTurn {
  readonly _tag: "You"
  readonly id: string
  readonly text: string
}

export interface TideTurn {
  readonly _tag: "Tide"
  readonly id: string
  readonly blocks: ReadonlyArray<Block>
  /** `interrupted`: cut off before its end, by Stop or a dropped connection. */
  readonly status: "streaming" | "done" | "error" | "interrupted"
  /** Why the turn ended without an answer. */
  readonly error: string | null
}

export type Turn = YouTurn | TideTurn

/** The angles call shows as cards, never as a tool line. */
const ANGLES_TOOL = "angles_show"

export const emptyTurn = (id: string): TideTurn => ({ _tag: "Tide", id, blocks: [], status: "streaming", error: null })

const blockId = (turn: TideTurn) => `${turn.id}:${turn.blocks.length}`

// Rounds answer in separate texts; they read as paragraphs of one answer.
const addText = (turn: TideTurn, text: string): TideTurn => {
  const last = turn.blocks.at(-1)
  if (last?._tag === "Text") {
    return { ...turn, blocks: [...turn.blocks.slice(0, -1), { ...last, text: `${last.text}\n\n${text}` }] }
  }
  return { ...turn, blocks: [...turn.blocks, { _tag: "Text", id: blockId(turn), text }] }
}

const addTool = (turn: TideTurn, row: ToolRow): TideTurn => {
  if (row.name === ANGLES_TOOL) return turn
  const last = turn.blocks.at(-1)
  if (last?._tag === "Tools") {
    return { ...turn, blocks: [...turn.blocks.slice(0, -1), { ...last, rows: [...last.rows, row] }] }
  }
  return { ...turn, blocks: [...turn.blocks, { _tag: "Tools", id: blockId(turn), rows: [row] }] }
}

const updateRows = (turn: TideTurn, update: (row: ToolRow) => ToolRow): TideTurn => ({
  ...turn,
  blocks: turn.blocks.map((block) => block._tag === "Tools" ? { ...block, rows: block.rows.map(update) } : block)
})

const addAngles = (turn: TideTurn, toolCallId: string, angles: ReadonlyArray<Angle>): TideTurn => {
  const id = `angles:${toolCallId}`
  if (turn.blocks.some((block) => block.id === id)) return turn
  return { ...turn, blocks: [...turn.blocks, { _tag: "Angles", id, angles }] }
}

const addProposal = (turn: TideTurn, entry: MemoryEntry): TideTurn => {
  const id = `memory:${entry.id}`
  if (turn.blocks.some((block) => block.id === id)) return turn
  return { ...turn, blocks: [...turn.blocks, { _tag: "Proposal", id, entry }] }
}

const settle = (turn: TideTurn, status: TideTurn["status"], error: string | null): TideTurn => {
  const last = turn.blocks.at(-1)
  const blocks = last?._tag === "Text"
    ? [...turn.blocks.slice(0, -1), { ...last, text: last.text.trimEnd() }]
    : turn.blocks
  const ended = updateRows(
    { ...turn, blocks },
    (row) => row.state === "running" ? { ...row, state: status === "done" ? "done" : "failed" } : row
  )
  return { ...ended, status, error }
}

const parseJson = (text: string): unknown =>
  Option.getOrNull(Schema.decodeOption(Schema.fromJsonString(Schema.Unknown))(text))

const isFailure = (event: AgUiSchema.ToolCallResultEvent): boolean => {
  const marker = event.metadata?.["effect/ai"]
  return Predicate.hasProperty(marker, "isFailure") && marker.isFailure === true
}

const decodeAngles = Schema.decodeUnknownOption(Schema.toCodecJson(AnglesEvent))
const decodeProposal = Schema.decodeUnknownOption(Schema.toCodecJson(MemoryProposalEvent))

/** The thread as stored, oldest first: each assistant message (one model round) joins the turn before it. */
export const turnsOf = (messages: ReadonlyArray<Message>): Array<Turn> => {
  const turns: Array<Turn> = []
  for (const message of messages) {
    if (message.role === "user") {
      // The post from X the model read is shown as the subject card, never as your words.
      const text = message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")
      turns.push({ _tag: "You", id: message.id, text })
      continue
    }

    const last = turns.at(-1)
    let turn: TideTurn = last?._tag === "Tide" ? last : emptyTurn(message.id)
    let error = turn.error
    for (const part of message.parts) {
      switch (part.type) {
        case "text":
          turn = addText(turn, part.text)
          break
        case "toolCall":
          turn = addTool(turn, { id: part.id, name: part.name, state: "running", params: part.params, result: null })
          break
        case "toolResult":
          turn = updateRows(
            turn,
            (row) =>
              row.id === part.id ? { ...row, state: part.isFailure ? "failed" : "done", result: part.result } : row
          )
          break
        case "angles":
          turn = addAngles(turn, part.toolCallId, part.angles)
          break
        case "memoryProposal":
          turn = addProposal(turn, part.entry)
          break
        case "error":
          error = part.message
          break
        case "xPost":
          break
      }
    }
    const status = error !== null ? "error" : message.interrupted ? "interrupted" : "done"
    const settled = settle(turn, status, error)
    if (last?._tag === "Tide") turns[turns.length - 1] = settled
    else turns.push(settled)
  }
  return turns
}

/** A turn after one more event of its run. */
export const applyEvent = (turn: TideTurn, event: AgUiSchema.Event): TideTurn => {
  switch (event.type) {
    case "TEXT_MESSAGE_START": {
      const last = turn.blocks.at(-1)
      return last?._tag === "Text" && last.text !== "" ? addText(turn, "") : turn
    }
    case "TEXT_MESSAGE_CONTENT": {
      const last = turn.blocks.at(-1)
      if (last?._tag !== "Text") return addText(turn, event.delta)
      return { ...turn, blocks: [...turn.blocks.slice(0, -1), { ...last, text: last.text + event.delta }] }
    }
    case "TOOL_CALL_START":
      return addTool(turn, {
        id: event.toolCallId,
        name: event.toolCallName,
        state: "running",
        params: "",
        result: null
      })
    case "TOOL_CALL_ARGS":
      return updateRows(
        turn,
        (row) =>
          row.id === event.toolCallId && typeof row.params === "string"
            ? { ...row, params: row.params + event.delta }
            : row
      )
    case "TOOL_CALL_END":
      return updateRows(
        turn,
        (row) =>
          row.id === event.toolCallId && typeof row.params === "string"
            ? { ...row, params: parseJson(row.params) }
            : row
      )
    case "TOOL_CALL_RESULT": {
      const result = typeof event.content === "string" ? parseJson(event.content) : null
      const state = isFailure(event) ? "failed" : "done"
      return updateRows(turn, (row) => row.id === event.toolCallId ? { ...row, state, result } : row)
    }
    case "CUSTOM":
      if (event.name === ANGLES_EVENT) {
        return Option.match(decodeAngles(event.value), {
          onNone: () => turn,
          onSome: ({ toolCallId, angles }) => addAngles(turn, toolCallId, angles)
        })
      }
      if (event.name === MEMORY_EVENT) {
        return Option.match(decodeProposal(event.value), {
          onNone: () => turn,
          onSome: ({ entry }) => addProposal(turn, entry)
        })
      }
      return turn
    case "RUN_FINISHED":
      return settle(turn, event.outcome?.type === "cancelled" ? "interrupted" : "done", null)
    case "RUN_ERROR":
      return settle(turn, "error", event.message)
    default:
      return turn
  }
}

/** A turn cut off on this side (Stop, or the connection dropped): what streamed stays, marked as interrupted. */
export const interrupt = (turn: TideTurn, error: string | null): TideTurn =>
  settle(turn, error === null ? "interrupted" : "error", error)

const COUNT = new Intl.PluralRules("en")

/** A field of a tool's parameters, when they have arrived whole. */
const param = (params: unknown, key: string): string | null => {
  if (!Predicate.isObject(params) || !Predicate.hasProperty(params, key)) return null
  const value = params[key]
  return typeof value === "string" ? value : null
}

const repliesIn = (result: unknown): number =>
  Array.isArray(result) ?
    result.reduce<number>((sum, post) => {
      const thread = Predicate.hasProperty(post, "thread") ? post.thread : null
      const posts = Predicate.hasProperty(thread, "posts") && Array.isArray(thread.posts) ? thread.posts.length : 0
      return sum + Math.max(0, posts - 1)
    }, 0) :
    0

/**
 * A tool call in words, done ("Read the post and 12 replies"), running ("Reading your memory for @maya") or failed
 * ("Couldn't finish reading the post"). `handleOf` names an account from its id or handle ("@maya").
 */
export const toolWords = (row: ToolRow, handleOf: (account: string) => string): string => {
  const account = param(row.params, "account")
  const named = account === null ? "" : ` for ${handleOf(account)}`
  const person = param(row.params, "person")
  const [done, doing] = ((): readonly [string, string] => {
    switch (row.name) {
      case "tide_posts_get": {
        const posts = Predicate.hasProperty(row.params, "posts") && Array.isArray(row.params.posts) ?
          row.params.posts.length :
          1
        if (posts > 1) return [`Read ${posts} posts`, `Reading ${posts} posts`]
        const replies = repliesIn(row.result)
        const more = replies === 0 ? "" : ` and ${replies} ${COUNT.select(replies) === "one" ? "reply" : "replies"}`
        return [`Read the post${more}`, "Reading the post"]
      }
      case "tide_context_get":
        return [`Read what ${appName} knows${named}`, `Reading what ${appName} knows${named}`]
      case "tide_memory_list":
        return person === null ?
          [`Read your memory${named}`, `Reading your memory${named}`] :
          [`Read what you noted about ${person}`, `Reading what you noted about ${person}`]
      case "tide_posts_since":
        return [`Read recent posts${named}`, `Reading recent posts${named}`]
      case "tide_people_get":
        return person === null
          ? ["Read about them", "Reading about them"]
          : [`Read about ${person}`, `Reading about ${person}`]
      case "tide_people_search": {
        const q = param(row.params, "q")
        return q === null ? ["Looked through your people", "Looking through your people"] : [
          `Searched your people for “${q}”`,
          `Searching your people for “${q}”`
        ]
      }
      case "tide_people_waiting":
        return [`Checked who's waiting on a reply${named}`, `Checking who's waiting on a reply${named}`]
      case "tide_mentions_since":
        return [`Read your mentions${named}`, `Reading your mentions${named}`]
      case "results":
        return [`Read your results${named}`, `Reading your results${named}`]
      case "tide_trends_list":
        return [`Read what's trending${named}`, `Reading what's trending${named}`]
      case "tide_suggestions_create":
        return [`Added a suggestion${named}`, `Adding a suggestion${named}`]
      case "tide_memory_write":
        return ["Proposed something to remember", "Proposing something to remember"]
      default:
        return [`Used ${row.name}`, `Using ${row.name}`]
    }
  })()
  switch (row.state) {
    case "done":
      return done
    case "running":
      return doing
    case "failed":
      return `Couldn't finish ${doing.charAt(0).toLowerCase()}${doing.slice(1)}`
  }
}
