/**
 * Lint rule that keeps layers out of function bodies, so each runtime builds a layer once.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

import { isMember } from "./Member.ts"

const functions = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])

const isGenerator = (node: ESTree.Node) =>
  (node.type === "FunctionDeclaration" || node.type === "FunctionExpression") && node.generator

// `layer`, `layerWebhook`, `ServerLayer` or `TelegramChatLive`, but not `players`.
const layerName = /^layer|Layer|Live$/

const nameOf = (node: ESTree.Node) => {
  const key = node.type === "VariableDeclarator" || node.type === "FunctionDeclaration"
    ? node.id
    : node.type === "Property" || node.type === "PropertyDefinition" || node.type === "MethodDefinition"
    ? node.key
    : undefined
  return key?.type === "Identifier" ? key.name : undefined
}

// The leftmost identifier of `Layer.unwrap(...).pipe(...)` or `Layer.mergeAll(...)`.
const rootOf = (node: ESTree.Node | null | undefined): string | undefined => {
  if (node?.type === "CallExpression") return rootOf(node.callee)
  if (node?.type === "MemberExpression") return rootOf(node.object)
  return node?.type === "Identifier" ? node.name : undefined
}

// `Layer.build` and `Layer.launch` consume a layer where they run, so they do not define one.
const consumers = ["build", "buildWithScope", "launch"]

// Code that builds a layer runs once per layer build, not once per call.
const isLayerDefinition = (ancestors: ReadonlyArray<ESTree.Node>) =>
  ancestors.some((node) => {
    const name = nameOf(node)
    if (name !== undefined && layerName.test(name)) return true
    return node.type === "CallExpression" && rootOf(node) === "Layer" && !isMember(node.callee, "Layer", consumers)
  })

// `sourceCode.getAncestors` types its nodes as bare spans, so walk the typed parents instead.
const ancestorsOf = (node: ESTree.Node) => {
  const ancestors: Array<ESTree.Node> = []
  for (let parent = node.parent; parent; parent = parent.parent) ancestors.push(parent)
  return ancestors
}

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
