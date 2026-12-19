/**
 * Lint rule that keeps workflows in Effect instead of async functions.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

/**
 * Rejects async function declarations, expressions, arrows and methods. Adapt a Promise-only library at the narrowest
 * edge with a disable comment that names the library.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow async functions in source" },
    messages: { async: "Write the workflow as an Effect. Adapt a Promise-only library at the narrowest edge." }
  },
  create(context) {
    const check = (node: ESTree.Function | ESTree.ArrowFunctionExpression) => {
      if (node.async) context.report({ node, messageId: "async" })
    }

    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check
    } as Visitor
  }
}

export default rule
