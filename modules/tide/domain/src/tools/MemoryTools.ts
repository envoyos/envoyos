/**
 * The tools that read and write memory: what tide knows about the owner, their accounts, people and posts.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import * as Struct from "effect/Struct"
import { MemoryId, XPostId } from "../Ids.ts"
import {
  Evidence,
  MemoryEntry,
  MemoryField,
  MemoryInput,
  MemoryKind,
  MemoryScope,
  MemoryStatus
} from "../memory/Memory.ts"
import { inline, MemoryDataParameter } from "./Parameters.ts"
import { AccountRef, ListOf, Paging, PersonRef, ShortMemory } from "./Shapes.ts"
import { ToolFailure } from "./ToolFailure.ts"

const MemoryIdParam = inline(MemoryId)
const XPostIdParam = inline(XPostId)

const Why = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500))

const Evidences = Schema.Array(Evidence).check(Schema.isMinLength(1), Schema.isMaxLength(20))

/**
 * `tide_memory_list`: memory entries by scope, account, person, post, kind, status or field.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MemoryList = Tool.make("tide_memory_list", {
  description: "Memory entries, newest first, filtered by scope, account, person, post, kind, status or field.",
  parameters: Schema.Struct({
    scope: Schema.optionalKey(MemoryScope),
    account: Schema.optionalKey(AccountRef),
    person: Schema.optionalKey(PersonRef),
    post: Schema.optionalKey(XPostIdParam),
    kind: Schema.optionalKey(MemoryKind),
    status: Schema.optionalKey(Schema.Array(MemoryStatus)),
    field: Schema.optionalKey(MemoryField),
    ...Paging
  }),
  success: ListOf(ShortMemory, MemoryEntry),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_memory_write`: a new entry, about an account or a person named by reference.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MemoryWrite = Tool.make("tide_memory_write", {
  description: "Write memory; its status says active or proposed. source chat needs quote (the owner's words).",
  parameters: MemoryInput.mapFields(
    Struct.assign({
      account: Schema.optionalKey(AccountRef),
      person: Schema.optionalKey(PersonRef),
      post: Schema.optionalKey(XPostIdParam),
      data: Schema.optionalKey(MemoryDataParameter),
      confidence: Schema.optionalKey(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))),
      supersedes: Schema.optionalKey(MemoryIdParam)
    }),
    { unsafePreserveChecks: true }
  ),
  success: MemoryEntry,
  failure: ToolFailure
})

/**
 * `tide_memory_update`: one change to an entry: an edit of the cycle's own proposal, a signal for or against it, or its
 * promotion.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MemoryUpdate = Tool.make("tide_memory_update", {
  description: "One change: text or data (edit your own proposal), signal with evidence (reinforce or contradict), " +
    "or status active (promote; NotEnoughSignals before seenCount 3).",
  parameters: Schema.Struct({
    id: MemoryIdParam,
    text: Schema.optionalKey(Why),
    data: Schema.optionalKey(MemoryDataParameter),
    signal: Schema.optionalKey(Schema.Literals(["reinforce", "contradict"])),
    evidence: Schema.optionalKey(Evidences),
    status: Schema.optionalKey(Schema.Literal("active"))
  }).check(Schema.makeFilter((update) => {
    const actions = [
      update.text !== undefined || update.data !== undefined,
      update.signal !== undefined,
      update.status !== undefined
    ]
    if (actions.filter(Boolean).length !== 1) return "exactly one of text or data, signal, status"
    return (update.signal !== undefined) === (update.evidence !== undefined) ||
      { path: ["evidence"], issue: "a signal, and only a signal, carries evidence" }
  })),
  success: MemoryEntry,
  failure: ToolFailure
})

/**
 * `tide_memory_retire`: retires an entry, or proposes retiring one the owner wrote.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MemoryRetire = Tool.make("tide_memory_retire", {
  description: "Retire an entry with why. One the owner wrote stays active with a retire proposal for them.",
  parameters: Schema.Struct({ id: MemoryIdParam, why: Why }),
  success: MemoryEntry,
  failure: ToolFailure
})
