/**
 * Lint rule that keeps mutable state out of module scope, where every runtime and test in a process would share it.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

import { reasons } from "./Reason.ts"

const collections = ["Map", "Set", "WeakMap", "WeakSet"]

// A `ReadonlyMap` or `ReadonlySet` annotation declares a lookup table that nothing writes to.
const isReadOnly = (declarator: ESTree.VariableDeclarator) => {
  const annotation = declarator.id.type === "Identifier" ? declarator.id.typeAnnotation?.typeAnnotation : undefined
  return annotation?.type === "TSTypeReference" && annotation.typeName.type === "Identifier" &&
    (annotation.typeName.name === "ReadonlyMap" || annotation.typeName.name === "ReadonlySet")
}

const isCollection = (node: ESTree.Node | null) =>
  node?.type === "NewExpression" && node.callee.type === "Identifier" && collections.includes(node.callee.name)

/**
 * Rejects a module-level `let`, and a module-level `new Map`, `new Set`, `new WeakMap` or `new WeakSet`, without a
 * comment on its line or the line above. A `ReadonlyMap` or `ReadonlySet` annotation also passes. Keep caches and
 * registries in a service, with a `Ref` or a `Cache` in its layer.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow unexplained mutable module state" },
    messages: {
      state: "Keep this state in a service, or say in a comment on this line or the line above why it is shared."
    }
  },
  create(context) {
    const explained = reasons(context)

    return {
      VariableDeclaration(node) {
        const parent = node.parent
        const module = parent.type === "Program" ||
          (parent.type === "ExportNamedDeclaration" && parent.parent.type === "Program")
        if (!module || explained(node.loc.start.line)) return

        for (const declarator of node.declarations) {
          const mutable = node.kind === "let" || (isCollection(declarator.init) && !isReadOnly(declarator))
          if (mutable) context.report({ node: declarator, messageId: "state" })
        }
      }
    } as Visitor
  }
}

export default rule
