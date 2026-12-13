/**
 * The tools that open and close a cycle, and read the context it works from.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import { Cycle, CycleStarted } from "../cycles/Cycle.ts"
import { CycleId, XPostId } from "../Ids.ts"
import { inline } from "./Parameters.ts"
import { AccountRef, PersonRef } from "./Shapes.ts"
import { ToolFailure } from "./ToolFailure.ts"

const CycleIdParam = inline(CycleId)
const XPostIdParam = inline(XPostId)

/**
 * `tide_cycle_start`: opens a cycle and says what is new on each account. The server's own `fallback` trigger is not
 * offered.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const CycleStart = Tool.make("tide_cycle_start", {
  description: "Start here: what is new per account since the last cycle, and its maxNewSuggestions. " +
    "CycleRunning: stop and say which runs.",
  parameters: Schema.Struct({ trigger: Schema.Literals(["automation", "manual", "chat", "weekly"]) }),
  success: CycleStarted,
  failure: ToolFailure
})

/**
 * `tide_cycle_finish`: closes the caller's cycle with its summary, which goes to the owner on Telegram.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const CycleFinish = Tool.make("tide_cycle_finish", {
  description: "Finish with a summary of at most 8 markdown lines (new, written, learned, needs the owner); " +
    "sent to the owner.",
  parameters: Schema.Struct({
    id: CycleIdParam,
    summary: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(4000))
  }),
  success: Cycle,
  failure: ToolFailure
}).annotate(Tool.Idempotent, true)

/**
 * `tide_context_get`: the account's context document as markdown (brief, rules, feedback, people, last cycle), with
 * sections for the people and posts named.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const ContextGet = Tool.make("tide_context_get", {
  description: "An account's context (brief, rules, proposed memory, feedback, people, last cycle). Read it " +
    "before writing for the account.",
  parameters: Schema.Struct({
    account: AccountRef,
    people: Schema.optionalKey(Schema.Array(PersonRef).check(Schema.isMaxLength(20))),
    posts: Schema.optionalKey(Schema.Array(XPostIdParam).check(Schema.isMaxLength(20)))
  }),
  success: Schema.String,
  failure: ToolFailure
}).annotate(Tool.Readonly, true)
