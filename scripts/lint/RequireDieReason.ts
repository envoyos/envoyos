/**
 * Lint rule that makes every `Effect.orDie` say why its failure is a defect.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, Visitor } from "@oxlint/plugins"

import { isMember } from "./Member.ts"

const directive = /^\s*(?:oxlint|eslint)-/

/**
 * Rejects `Effect.orDie` without a comment on its line or the line above. The comment says why the failure cannot
 * happen or why no caller could handle it.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Require a reason comment next to Effect.orDie" },
    messages: { reason: "Say in a comment on this line or the line above why this failure is a defect." }
  },
  create(context) {
    const comments = context.sourceCode.getAllComments().filter((comment) => !directive.test(comment.value))

    return {
      MemberExpression(node) {
        if (!isMember(node, "Effect", ["orDie"])) return

        const line = node.loc.start.line
        const explained = comments.some((comment) => comment.loc.start.line <= line && comment.loc.end.line >= line - 1)
        if (!explained) context.report({ node, messageId: "reason" })
      }
    } as Visitor
  }
}

export default rule
