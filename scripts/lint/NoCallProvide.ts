/**
 * Lint rule that keeps layers out of function bodies, so each runtime builds a layer once.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

import { ancestorsOf, isLayerDefinition } from "./Layer.ts"
import { isMember } from "./Member.ts"

const functions = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])

const isGenerator = (node: ESTree.Node) =>
  (node.type === "FunctionDeclaration" || node.type === "FunctionExpression") && node.generator

const mentionsLayer = (node: ESTree.Node | undefined, text: string) =>
  node !== undefined && /\.layer\w*\b|\bLayer\./.test(text.slice(node.start, node.end))

/**
 * Rejects `Effect.provide` of a layer inside a function, and `Layer.provide` inside an Effect generator. A function
 * requires the service in `R`, and the entry point or role provides it once. Layer constants, layer factories and code
 * inside a `Layer.*` constructor may provide their dependencies, because they run once per layer build.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow per-call layer provides" },
    messages: { provide: "Require the service in R and provide its layer once at the entry point or in a layer." }
  },
  create(context) {
    return {
      CallExpression(node) {
        const ancestors = ancestorsOf(node)
        // A plain function that returns `layer.pipe(Layer.provide(...))` is a layer factory. A generator is an Effect
        // body, which runs per call.
        const perCall = isMember(node.callee, "Layer", ["provide", "provideMerge"])
          ? ancestors.some(isGenerator)
          : isMember(node.callee, "Effect", ["provide"]) && mentionsLayer(node.arguments[0], context.sourceCode.text) &&
            ancestors.some((ancestor) => functions.has(ancestor.type))
        if (perCall && !isLayerDefinition(ancestors)) context.report({ node, messageId: "provide" })
      }
    } as Visitor
  }
}

export default rule
