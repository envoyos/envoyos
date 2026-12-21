/**
 * Lint rule that keeps untyped failures out of Effect code.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

import { isMember } from "./Member.ts"

const isText = (node: ESTree.Node): boolean =>
  (node.type === "Literal" && typeof node.value === "string") ||
  node.type === "TemplateLiteral" ||
  (node.type === "BinaryExpression" && node.operator === "+" && (isText(node.left) || isText(node.right)))

const isPlainError = (node: ESTree.Node) =>
  node.type === "NewExpression" && node.callee.type === "Identifier" && node.callee.name === "Error"

/**
 * Rejects `Effect.fail` and `Effect.die` of a string, a template or a plain `new Error(...)`. Fail with a tagged
 * error that carries a `reason` instead, so callers can match on it.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow string and plain Error failures" },
    messages: { string: "Fail with a tagged error that carries a reason, not a string or a plain Error." }
  },
  create(context) {
    return {
      CallExpression(node) {
        const [argument] = node.arguments
        if (!isMember(node.callee, "Effect", ["fail", "die"]) || argument === undefined) return
        if (isText(argument) || isPlainError(argument)) context.report({ node, messageId: "string" })
      }
    } as Visitor
  }
}

export default rule
