/**
 * What an agent run did and why it stopped, in the owner's words.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentRunDetail } from "@envoyos/api/Agents"

import { humanize } from "../../../lib/humanize.ts"

type Run = typeof AgentRunDetail.Type

const reasons = new Map([
  ["Limited", "It reached its cost limit, or the AI provider was too busy."],
  ["Budget", "It reached a spending limit."],
  ["Denied", "It used all its turns, or asked for something it may not do."],
  ["Invalid", "The model gave an answer the agent couldn’t use."],
  ["Unavailable", "The AI provider was unavailable."],
  ["Cancelled", "Something it needed was cancelled."],
  ["Failed", "A step it needed failed."],
  ["ResultLost", "It lost the result of a step, and stopped so it wouldn’t repeat it."],
  ["StepFailed", "A step went wrong."],
  ["Delegation", "It couldn’t start another agent."],
  ["JoinFailed", "It couldn’t collect what another agent did."]
])

/**
 * Why a run stopped early, or `undefined` for a run that did not.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function stopReason({ status, reason }: Pick<Run, "status" | "reason">) {
  if (status === "timed_out") return "It ran out of time."
  if (status !== "failed") return

  return reason ? reasons.get(reason) ?? humanize(reason) + "." : "It stopped without a reason."
}

/**
 * One step as a title, with the outcome that picks its mark.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function stepText({ kind, operation }: Run["steps"][number]) {
  const action = operation ? humanize(operation) : undefined

  switch (kind) {
    case "model":
      return { name: action ? "Chose what to do" : "Wrote an answer", outcome: "" }
    case "tool":
      return { name: action ?? "Used a tool", outcome: "Completed" }
    case "approval":
      return { name: "Asked you first" + (action ? ": " + action : ""), outcome: "Awaiting approval" }
    case "retry":
      return { name: "Waited, then tried again", outcome: "" }
    case "failure":
      return { name: "Failed", outcome: "failed" }
    default:
      return { name: humanize(kind), outcome: "" }
  }
}
