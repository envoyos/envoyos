/**
 * Lint rule that rejects test assertions which pass for any failure.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

const message = "Assert the expected failure with expectFailure from @envoyos/testing/Failures."

const isMember = (node: ESTree.Node | undefined, objects: ReadonlyArray<string>, property: string) =>
  node?.type === "MemberExpression" &&
  node.object.type === "Identifier" &&
  objects.includes(node.object.name) &&
  node.property.type === "Identifier" &&
  node.property.name === property

// `yield* Effect.flip(run())` or `yield* run().pipe(..., Effect.flip)` as a statement keeps no failure to check.
const isDiscardedFlip = (node: ESTree.Expression) => {
  if (node.type !== "YieldExpression" || !node.delegate || node.argument?.type !== "CallExpression") return false

  const { callee, arguments: args } = node.argument
  if (isMember(callee, ["Effect"], "flip")) return true

  return callee.type === "MemberExpression" &&
    callee.property.type === "Identifier" &&
    callee.property.name === "pipe" &&
    isMember(args.at(-1), ["Effect"], "flip")
}

const isTruthAssertion = (callee: ESTree.Node) =>
  isMember(callee, ["assert"], "isTrue") ||
  isMember(callee, ["assert"], "ok") ||
  (callee.type === "Identifier" && callee.name === "assertTrue")

// `assert.isTrue(Exit.isFailure(exit))` passes for any failure, including the wrong one.
const isAnyFailure = (node: ESTree.Node | undefined) => {
  const value = node?.type === "YieldExpression" ? node.argument : node
  return value?.type === "CallExpression" && isMember(value.callee, ["Effect", "Exit", "Result"], "isFailure")
}

/**
 * Rejects a discarded `Effect.flip` and a truth assertion over `isFailure`, which pass for any failure instead of the
 * expected one.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Require failure assertions to name the expected failure" },
    messages: { unchecked: message }
  },
  create(context) {
    return {
      ExpressionStatement(node) {
        if (isDiscardedFlip(node.expression)) context.report({ node, messageId: "unchecked" })
      },
      CallExpression(node) {
        if (isTruthAssertion(node.callee) && isAnyFailure(node.arguments[0])) {
          context.report({ node, messageId: "unchecked" })
        }
      }
    } as Visitor
  }
}

export default rule
