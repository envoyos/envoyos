/**
 * Recognizes code that builds a layer for the local lint rules. A layer builds once per runtime, so its body may do
 * what a per-call function may not.
 * @stability unstable
 * @since 0.0.1
 */
import type { ESTree } from "@oxlint/plugins"

import { isMember } from "./Member.ts"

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

/**
 * The leftmost identifier of `Layer.unwrap(...).pipe(...)` or `Layer.mergeAll(...)`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const rootOf = (node: ESTree.Node | null | undefined): string | undefined => {
  if (node?.type === "CallExpression") return rootOf(node.callee)
  if (node?.type === "MemberExpression") return rootOf(node.object)
  return node?.type === "Identifier" ? node.name : undefined
}

// `Layer.build` and `Layer.launch` consume a layer where they run, so they do not define one.
const consumers = ["build", "buildWithScope", "launch"]

/**
 * Whether a node with these ancestors runs once per layer build: inside a layer constant, a layer factory or a
 * `Layer.*` constructor.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isLayerDefinition = (ancestors: ReadonlyArray<ESTree.Node>) =>
  ancestors.some((node) => {
    const name = nameOf(node)
    if (name !== undefined && layerName.test(name)) return true
    return node.type === "CallExpression" && rootOf(node) === "Layer" && !isMember(node.callee, "Layer", consumers)
  })

/**
 * The parents of a node, nearest first. `sourceCode.getAncestors` types its nodes as bare spans, so this walks the
 * typed parents instead.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const ancestorsOf = (node: ESTree.Node) => {
  const ancestors: Array<ESTree.Node> = []
  for (let parent = node.parent; parent; parent = parent.parent) ancestors.push(parent)
  return ancestors
}
